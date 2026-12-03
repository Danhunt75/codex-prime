import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import initialTools from '../src/initial-tools.js';
test('arborescence, accueil conservé hors intégration du consentement et inventaire des 31 outils',async()=>{
 const root=new URL('../../',import.meta.url),names=await readdir(root);
 assert.ok(names.includes('Readme.md'));assert.equal(names.includes('README.md'),false);
 for(const path of ['index.html','outils.html','worker/index.js','worker/wrangler.jsonc','worker/package.json','worker/package-lock.json','.github/workflows/deploy-worker.yml'])await access(new URL(path,root));
 const config=JSON.parse(await readFile(new URL('worker/wrangler.jsonc',root),'utf8'));
 assert.equal(config.name,'codex-prime-api');assert.equal(config.main,'index.js');assert.equal(config.env.production.name,'formation');
 const text=await readFile(new URL('index.html',root),'utf8');
 const home=Buffer.from(text.replace('<link rel="stylesheet" href="consentement.css">\n<script src="consentement.js" defer></script>\n','').replace('<li><a href="cookies.html" data-consent-open>Paramétrer vos choix</a></li>\n      ','').trimEnd()+'\n');
 assert.equal(createHash('sha1').update('blob '+home.byteLength+'\0').update(home).digest('hex'),'fa3523b7f498bc4fc9164059381430bcb77f4db4');
 const html=await readFile(new URL('outils.html',root),'utf8');
 const rows=[...html.matchAll(/<th scope="row"><a href="([^"]+)">([^<]+)<\/a><\/th>/g)].map(match=>[match[2],match[1]]);
 assert.equal(rows.length,31);assert.deepEqual(rows,initialTools.map(tool=>[tool.champs.nom,tool.champs.url]));
});

