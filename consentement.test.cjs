const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {JSDOM, requestInterceptor} = createRequire(path.join(__dirname,'worker/package.json'))('jsdom');
const root=__dirname, key='codex-prime-consentement';
const code=fs.readFileSync(path.join(root,'consentement.js'),'utf8');
function fixture(value, storageBroken=false, extra='') {
  const dom=new JSDOM(`<body><main><button id="before">Contenu</button></main><footer class="site-footer"><a href="cookies.html" data-consent-open>Paramétrer vos choix</a></footer><a href="cookies.html" data-consent-href="/api/connexion">Connexion</a><button data-consent-control disabled>Recharger</button>${extra}</body>`,{url:'https://codex-prime-crl.pages.dev/outils.html',runScripts:'outside-only'});
  const w=dom.window;
  // jsdom does not implement native dialog layout, modal focus trapping or cancel on Escape.
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  if(value!==undefined)w.localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value));
  if(storageBroken){w.Storage.prototype.setItem=()=>{throw Error('disabled');};w.Storage.prototype.getItem=()=>{throw Error('disabled');};}
  w.eval(code);
  const click=selector=>w.document.querySelector(selector).click();
  return {dom,w,click,dialog:w.document.querySelector('dialog'),stored:()=>JSON.parse(w.localStorage.getItem(key))};
}
function valid(yes=false){const now=new Date();const end=new Date(now);end.setUTCMonth(end.getUTCMonth()+5);return{version:'2026-12-03',date:now.toISOString(),expiration:end.toISOString(),usages:{'gestion-locative':yes}};}
test('première visite : non, trois choix identiques, aucun stockage avant action',()=>{
 const f=fixture();try{assert.ok(f.dialog.open);assert.equal(f.stored(),null);assert.equal(f.w.Consentement.autorise('gestion-locative'),false);assert.equal(f.dialog.querySelector('input').checked,false);assert.equal(f.dialog.querySelectorAll('#consentement-premier button').length,3);assert.equal(f.w.document.activeElement.textContent,'Tout refuser');assert.equal(f.w.document.querySelector('[data-consent-href]').getAttribute('href'),'cookies.html');}finally{f.w.close();}
});
test('tout refuser mémorise version, date et six mois calendaires au maximum',()=>{
 const f=fixture();try{f.click('[data-action="refuser"]');const c=f.stored();assert.equal(c.version,'2026-12-03');assert.equal(c.usages['gestion-locative'],false);assert.ok(new Date(c.expiration)>new Date(c.date));assert.ok(new Date(c.expiration)-new Date(c.date)<=184*86400000);assert.equal(f.dialog.open,false);}finally{f.w.close();}
});
test('personnaliser puis enregistrer sans activer reste un refus',()=>{
 const f=fixture();try{f.click('[data-action="personnaliser"]');assert.equal(f.dialog.querySelector('input').checked,false);assert.equal(f.w.document.activeElement.id,'consentement-gestion');f.dialog.querySelector('form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));assert.equal(f.stored().usages['gestion-locative'],false);}finally{f.w.close();}
});
test('oui personnalisé active les contrôles et la connexion',()=>{
 const f=fixture();try{f.click('[data-action="personnaliser"]');f.click('input');f.dialog.querySelector('form').dispatchEvent(new f.w.Event('submit',{cancelable:true}));assert.equal(f.stored().usages['gestion-locative'],true);assert.equal(f.w.document.querySelector('[data-consent-control]').disabled,false);assert.equal(f.w.document.querySelector('[data-consent-href]').getAttribute('href'),'/api/connexion');}finally{f.w.close();}
});
test('cancel du dialogue (Échap natif) enregistre un refus total',()=>{
 const f=fixture();try{const event=new f.w.Event('cancel',{cancelable:true});f.dialog.dispatchEvent(event);assert.ok(event.defaultPrevented);assert.equal(f.stored().usages['gestion-locative'],false);}finally{f.w.close();}
});
test('refus conservé au rechargement, lien de pied de page réouvre',()=>{
 const f=fixture(valid());try{assert.equal(f.dialog.open,false);f.click('[data-consent-open]');assert.equal(f.dialog.open,true);}finally{f.w.close();}
});
test('choix corrompu, autre version, périmé, futur ou expiration excessive redemandent',()=>{
 for(const value of ['{', {...valid(),version:'ancienne'}, {...valid(),expiration:'2020-01-01'}, {...valid(),date:'2099-01-01'}, {...valid(),expiration:'2099-01-01'}, {...valid(),usages:{'gestion-locative':'oui'}}]){const f=fixture(value);try{assert.ok(f.dialog.open);assert.equal(f.w.Consentement.autorise('gestion-locative'),false);}finally{f.w.close();}}
});
test('stockage indisponible : panneau utilisable et message explicite',()=>{
 const f=fixture(undefined,true);try{f.click('[data-action="refuser"]');assert.equal(f.dialog.open,false);assert.match(f.w.document.querySelector('[role="status"]').textContent,/indisponible/);}finally{f.w.close();}
});
test('suppression dans un autre onglet redemande les choix',()=>{
 const f=fixture(valid());try{f.w.localStorage.removeItem(key);f.w.dispatchEvent(new f.w.StorageEvent('storage',{key}));assert.ok(f.dialog.open);}finally{f.w.close();}
});
test('vidéo : modèle inerte, refus ne crée aucune iframe, oui puis clic crée le lecteur',()=>{
 const f=fixture(undefined,false,'<template data-consent-video><iframe src="https://video.example/embed" title="Démonstration"></iframe></template>');try{assert.equal(f.w.document.querySelector('iframe'),null);const button=[...f.w.document.querySelectorAll('button')].find(x=>x.textContent==='Afficher la vidéo');button.click();assert.equal(f.w.document.querySelector('iframe'),null);f.click('[data-action="accepter"]');assert.equal(f.w.document.querySelector('iframe'),null);button.click();assert.ok(f.w.document.querySelector('iframe'));}finally{f.w.close();}
});
test('toutes les pages intègrent le panneau et aucun chargement distant actif',()=>{
 for(const file of fs.readdirSync(root).filter(x=>x.endsWith('.html'))){const d=new JSDOM(fs.readFileSync(path.join(root,file),'utf8')).window.document;assert.ok(d.querySelector('script[src="consentement.js"][defer]'),file);assert.ok(d.querySelector('link[href="consentement.css"]'),file);assert.ok(d.querySelector('footer [data-consent-open]'),file);for(const node of d.querySelectorAll('script[src],iframe[src],img[src],link[href],video[src],source[src]')){assert.ok(!/^https?:/.test(node.getAttribute('src')||node.getAttribute('href')),file);}assert.equal(d.querySelectorAll('template[data-consent-service] script').length,0);d.defaultView.close();}
});
test('parse HTML réel avec chargeur instrumenté : aucun service optionnel avant choix ou refus',async()=>{
 const requests=[];
 const resources={interceptors:[requestInterceptor(request=>{requests.push(request.url);return new Response('',{headers:{'Content-Type':request.url.endsWith('.css')?'text/css':'text/javascript'}});})]};
 const dom=new JSDOM(fs.readFileSync(path.join(root,'outils.html'),'utf8'),{url:'https://codex-prime-crl.pages.dev/outils.html',resources,runScripts:'dangerously',beforeParse(w){w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;};}});
 try{dom.window.eval(code);dom.window.document.querySelector('[data-action="refuser"]').click();await new Promise(r=>setImmediate(r));assert.ok(requests.every(url=>!url.includes('challenges.cloudflare.com')&&!url.includes('/api/')&&!url.includes('outils-app.js')&&!url.includes('outils-config.js')),requests.join('\n'));}finally{dom.window.close();}
});
