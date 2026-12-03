import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { createHandler } from '../index.js';
import { Bucket } from './helpers.js';
import initialTools from '../src/initial-tools.js';
const origin='https://codex-prime-crl.pages.dev';
const html=await readFile(new URL('../../outils.html',import.meta.url),'utf8');
let serial=0;
async function eventually(predicate){
 const deadline=Date.now()+2000;
 while(!predicate()){if(Date.now()>deadline)assert.fail('Le résultat attendu n’est pas apparu.');await delay(5);}
}
async function mount(t,{authorized=true,custom=false,comment=false,commentsForEveryTool=false,partial=false,legacyAPI=false,consent=true}={}){
 const env={DATA:new Bucket(),ALLOWED_ORIGIN:origin};
 const handler=createHandler({identity:async token=>{if(token!=='authorized')throw Object.assign(Error('Connexion requise'),{status:401});},turnstile:async token=>{assert.equal(token,'valid');}});
 const call=(path,method='GET',body)=>handler.fetch(new Request(origin+'/api'+path,{method,headers:{'Content-Type':'application/json','Cf-Access-Jwt-Assertion':'authorized'},...(body?{body:JSON.stringify(body)}:{})}),env);
 await call('/initialiser','POST',{turnstileToken:'valid'});
 if(custom){const tool=await(await env.DATA.get('outils/outil-001.json')).json();tool.champs={...tool.champs,actif:true,budget:12.5,echeance:'2026-12-15',tags:['a',true,3],options:{revue:true},facultatif:null};await env.DATA.put('outils/outil-001.json',JSON.stringify(tool));}
 if(partial)env.DATA.data.delete('outils/outil-031.json');
 const texte='<img src=x onerror=alert(1)> Un commentaire déjà enregistré';
 if(comment)await call('/outils/outil-001/commentaires','POST',{texte,turnstileToken:'valid'});
 if(commentsForEveryTool){for(const tool of initialTools){for(const number of [1,2])await call('/outils/'+tool.outilId+'/commentaires','POST',{texte:'Commentaire '+number+' pour '+tool.outilId,turnstileToken:'valid'});}}
 const dom=new JSDOM(html,{url:origin+'/outils.html'}),requests=[];
 const originals=new Map(['window','document','location','fetch'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,location:dom.window.location});
 dom.window.Consentement={autorise:()=>consent};
 dom.window.OUTILS_CONFIG={apiBaseUrl:'/api',turnstileSiteKey:'public-test-key',turnstileAction:'soumission'};
 dom.window.turnstile={render(_box,options){options.callback('valid');return 1;},reset(){}};
 globalThis.fetch=async(path,options={})=>{
  const url=new URL(path,origin);requests.push({path:url.pathname,method:options.method||'GET',body:options.body?JSON.parse(options.body):null});
  const headers=new Headers(options.headers);headers.set('Origin',origin);if(authorized&&url.origin===origin)headers.set('Cf-Access-Jwt-Assertion','authorized');
  const response=await handler.fetch(new Request(url,{...options,headers}),env);
  if(legacyAPI&&url.pathname==='/api/outils'&&response.ok){const data=await response.json();delete data.commentaires;return new Response(JSON.stringify(data),{status:response.status,headers:response.headers});}
  return response;
 };
 t.after(()=>{dom.window.close();for(const[key,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
 const app=await import(new URL('../../outils-app.js?test='+(++serial),import.meta.url));await app.default;
 return{dom,document:dom.window.document,env,requests,texte};
}
test('la page charge les commentaires avec les fiches et affiche le texte sans exécuter de HTML',async t=>{
 const{document,requests,texte}=await mount(t,{comment:true});
 assert.deepEqual(requests.map(request=>request.path),['/api/session','/api/outils']);
 const row=document.querySelector('[data-outil-id="outil-001"]');assert.equal(row.querySelector('.comment p').textContent,texte);assert.equal(row.querySelector('.comment img'),null);
 assert.equal(document.querySelector('[data-outil-id="outil-002"] .comment'),null);assert.equal(document.querySelectorAll('[data-outil-id]').length,31);
});
test('sans accord, même une importation directe de l’application ne contacte pas l’API',async t=>{
 const{requests}=await mount(t,{consent:false});assert.equal(requests.length,0);
});
test('retrait : le bouton de rechargement ne lance plus de requête API',async t=>{
 const{requests,dom,document}=await mount(t);
 dom.window.Consentement={autorise:()=>false};
 dom.window.dispatchEvent(new dom.window.CustomEvent('consentement-change',{detail:{autorise:false}}));
 const before=requests.length;document.getElementById('reload-tools').click();
 await eventually(()=>document.getElementById('cloud-status').textContent.includes('désactivés'));
 assert.equal(requests.length,before);
});
test('le formulaire préremplit tous les champs et envoie leurs types exacts, puis recharge sans toucher B',async t=>{
 const{document,dom,env,requests}=await mount(t,{custom:true,comment:true});
 const b=await(await env.DATA.get('outils/outil-002.json')).json(),commentsBefore=[...env.DATA.data].filter(([key])=>key.startsWith('commentaires/'));
 const row=document.querySelector('[data-outil-id="outil-001"]'),form=row.querySelector('form.tool-form');
 assert.equal(form.querySelector('[name="actif"]').checked,true);assert.equal(form.querySelector('[name="budget"]').type,'number');assert.equal(form.querySelector('[name="echeance"]').type,'date');assert.deepEqual(JSON.parse(form.querySelector('[name="tags"]').value),['a',true,3]);assert.equal(form.querySelectorAll('[name]').length,13);
 form.querySelector('[name="actif"]').checked=false;form.querySelector('[name="budget"]').value='0';form.querySelector('[name="tags"]').value='["b", false, 9]';
 form.querySelector('[name="options"]').value='{"revue":false}';form.querySelector('[name="echeance"]').value='';form.querySelector('[name="nom"]').value='Nom modifié';form.querySelector('[name="url"]').value='https://example.org/nouvelle';
 const details=form.closest('details');details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
 await eventually(()=>document.getElementById('cloud-status').textContent.includes('Fiche enregistrée'));
 const sent=requests.find(request=>request.method==='PUT').body.champs;
 assert.equal(sent.actif,false);assert.equal(sent.budget,0);assert.equal(sent.echeance,'');assert.deepEqual(sent.tags,['b',false,9]);assert.deepEqual(sent.options,{revue:false});assert.equal(sent.facultatif,null);
 const saved=await(await env.DATA.get('outils/outil-001.json')).json();assert.deepEqual(saved.champs,sent);assert.equal(saved.typesChamps.echeance,'date');
 assert.equal(document.querySelector('[data-outil-id="outil-001"] [name="echeance"]').type,'date');
 assert.deepEqual(await(await env.DATA.get('outils/outil-002.json')).json(),b);assert.deepEqual([...env.DATA.data].filter(([key])=>key.startsWith('commentaires/')),commentsBefore);
});
test('un JSON invalide dans un champ personnalisé bloque l’envoi et conserve R2',async t=>{
 const{document,dom,env,requests}=await mount(t,{custom:true}),before=JSON.stringify([...env.DATA.data]);
 const form=document.querySelector('[data-outil-id="outil-001"] form.tool-form');form.querySelector('[name="tags"]').value='ceci n’est pas une liste JSON';
 const details=form.closest('details');details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
 await eventually(()=>form.querySelector('[role="status"]').textContent.includes('JSON invalide'));assert.equal(requests.some(request=>request.method==='PUT'),false);assert.equal(JSON.stringify([...env.DATA.data]),before);
});
test('sans session autorisée les formulaires de modification et d’ajout restent désactivés',async t=>{
 const{document,requests}=await mount(t,{authorized:false});
 assert.equal(document.querySelectorAll('[data-outil-id] form').length,0);assert.equal(document.getElementById('connect-link').hidden,false);assert.equal(document.getElementById('init-tools').hidden,true);assert.equal(requests.some(request=>['PUT','POST'].includes(request.method)),false);
});
test('les 31 outils ont chacun tous leurs champs, leur formulaire et deux commentaires propres',async t=>{
 const{document,requests}=await mount(t,{commentsForEveryTool:true});
 for(const tool of initialTools){
  const row=document.querySelector('[data-outil-id="'+tool.outilId+'"]');assert.ok(row,tool.outilId);
  const forms=row.querySelectorAll('form');assert.equal(forms.length,2,tool.outilId);assert.equal(forms[0].getAttribute('aria-label'),'Modifier la fiche '+tool.champs.nom);
  assert.deepEqual([...forms[0].querySelectorAll('[name]')].map(input=>input.name).sort(),Object.keys(tool.champs).sort(),tool.outilId);
  for(const[key,value]of Object.entries(tool.champs))assert.equal(forms[0].querySelector('[name="'+key+'"]').value,value,tool.outilId+' '+key);
  assert.equal(forms[1].getAttribute('aria-label'),'Ajouter un commentaire pour '+tool.champs.nom);assert.ok(forms[1].querySelector('textarea[name="texte"]'));
  assert.deepEqual([...row.querySelectorAll('.comment p')].map(node=>node.textContent).sort(),[1,2].map(number=>'Commentaire '+number+' pour '+tool.outilId));
 }
 assert.equal(document.querySelectorAll('[data-outil-id] form').length,62);assert.equal(document.querySelectorAll('.comment').length,62);assert.deepEqual(requests.map(request=>request.path),['/api/session','/api/outils']);
});
test('une initialisation partielle garde les 31 outils visibles et peut être complétée sans écraser les fiches',async t=>{
 const{document,dom,env}=await mount(t,{partial:true,custom:true}),before=await(await env.DATA.get('outils/outil-001.json')).json();
 assert.equal(document.querySelectorAll('[data-outil-id]').length,31);assert.equal(document.getElementById('init-tools').hidden,false);
 const details=document.getElementById('init-tools');details.open=true;details.dispatchEvent(new dom.window.Event('toggle'));
 document.getElementById('init-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
 await eventually(()=>document.getElementById('cloud-status').textContent.includes('1 fiches créées'));
 assert.equal(document.querySelectorAll('[data-outil-id] form').length,62);assert.equal(document.getElementById('init-tools').hidden,true);assert.deepEqual(await(await env.DATA.get('outils/outil-001.json')).json(),before);
});

test('la page lit aussi les commentaires au chargement avec le Worker existant avant son redéploiement',async t=>{
 const{document,requests,texte}=await mount(t,{comment:true,legacyAPI:true});
 assert.equal(document.querySelector('[data-outil-id="outil-001"] .comment p').textContent,texte);
 assert.equal(document.querySelectorAll('[data-outil-id] form').length,62);
 assert.equal(requests.filter(request=>request.path.endsWith('/commentaires')).length,31);
 assert.equal(document.querySelector('[data-outil-id="outil-002"] .comment'),null);
});

