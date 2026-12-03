import initialTools from './src/initial-tools.js';
import { typesChamps, validateChamps } from './src/champs.js';

const ID = /^outil-\d{3}$/;
const knownTools = new Map(initialTools.map(t => [t.outilId, t]));
const keySets = new Map();
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (status, message) => { throw new HttpError(status, message); };
const options = { httpMetadata: { contentType: 'application/json; charset=utf-8' } };
function b64url(value) { const text = value.replace(/-/g, '+').replace(/_/g, '/'); const padded = text + '='.repeat((4 - text.length % 4) % 4); return Uint8Array.from(atob(padded), c => c.charCodeAt(0)); }
function jsonPart(value) { return JSON.parse(new TextDecoder().decode(b64url(value))); }
async function jwks(domain) { const cached = keySets.get(domain); if (cached && cached.expires > Date.now()) return cached.keys; const response = await fetch(`https://${domain}/cdn-cgi/access/certs`); if (!response.ok) throw new Error('JWKS unavailable'); const keys = (await response.json()).keys; keySets.set(domain, { keys, expires: Date.now() + 300000 }); return keys; }

export async function verifyAccess(token, env, suppliedKeySet) {
  const domain = env.ACCESS_TEAM_DOMAIN;
  if (!domain || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(domain) || !env.ACCESS_AUD) fail(503, 'La connexion autorisée reste à configurer. Écriture désactivée.');
  if (!token) fail(401, 'Connexion requise.');
  try {
    const parts = token.split('.'); if (parts.length !== 3) throw new Error('jwt');
    const header = jsonPart(parts[0]); const payload = jsonPart(parts[1]); if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('alg');
    let key;
    if (suppliedKeySet) key = typeof suppliedKeySet === 'function' ? await suppliedKeySet({ alg: header.alg, kid: header.kid }) : suppliedKeySet;
    else { const jwk = (await jwks(domain)).find(item => item.kid === header.kid); if (!jwk) throw new Error('kid'); key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']); }
    const valid = await crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    const now = Math.floor(Date.now() / 1000); const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!valid || payload.iss !== `https://${domain}` || !audience.includes(env.ACCESS_AUD) || typeof payload.exp !== 'number' || payload.exp <= now || typeof payload.iat !== 'number' || payload.iat > now + 60 || typeof payload.sub !== 'string' || typeof payload.email !== 'string') throw new Error('claims');
    if (env.EDITOR_EMAIL && payload.email.toLowerCase() !== env.EDITOR_EMAIL.trim().toLowerCase()) fail(403, 'Ce compte ne peut pas modifier les données.');
    return payload;
  } catch (error) { if (error instanceof HttpError) throw error; fail(401, 'Session invalide ou expirée.'); }
}
export async function verifyTurnstile(token, request, env) { if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_HOSTNAME || env.TURNSTILE_ACTION !== 'soumission') fail(503, 'Turnstile reste à configurer.'); if (typeof token !== 'string' || !token || token.length > 2048) fail(400, 'Validation Turnstile requise.'); const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }); const ip = request.headers.get('CF-Connecting-IP'); if (ip) form.set('remoteip', ip); let result; try { const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form, signal: AbortSignal.timeout(10000) }); if (!response.ok) fail(502, 'Vérification Turnstile indisponible.'); result = await response.json(); } catch { fail(502, 'Vérification Turnstile indisponible. Réessaye.'); } if (!result.success || result.hostname !== env.TURNSTILE_HOSTNAME || result.action !== env.TURNSTILE_ACTION) fail(403, 'Validation Turnstile refusée.'); }
async function bodyJSON(request) { if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) fail(415, 'JSON attendu.'); if (Number(request.headers.get('Content-Length')) > 16384) fail(413, 'Requête trop volumineuse.'); const text = await request.text(); if (text.length > 16384) fail(413, 'Requête trop volumineuse.'); let body; try { body = JSON.parse(text); } catch { fail(400, 'JSON invalide.'); } if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Objet JSON requis.'); return body; }
async function readAll(bucket, prefix) { const objects = []; let cursor; do { const page = await bucket.list({ prefix, cursor }); objects.push(...page.objects); cursor = page.truncated ? page.cursor : undefined; } while (cursor); const records = await Promise.all(objects.map(async o => { const obj = await bucket.get(o.key); return obj ? obj.json() : null; })); return records.filter(Boolean); }
async function recordEdition(env, editor, action, target) { if (!editor?.email || !env.DATA) fail(500, 'Journalisation de la modification impossible.'); const entry = { id: crypto.randomUUID(), action, target, email: editor.email, date: new Date().toISOString() }; await env.DATA.put(`edition-audit/${entry.id}.json`, JSON.stringify(entry), options); }

const editionHome = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Espace d’édition — Codex Prime</title>
  <style>
    * { box-sizing: border-box }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; background: radial-gradient(ellipse at top right, #265549, transparent 62%), #102a24; color: #152c25; font: 1rem/1.6 system-ui, sans-serif }
    main { width: min(100%, 46rem); padding: clamp(1.5rem, 6vw, 4rem); border-radius: 1.75rem; background: #fffaf0; box-shadow: 0 1.5rem 5rem #081c16a0 }
    .brand { margin: 0; color: #31614e; font-weight: 750; letter-spacing: .16em; text-transform: uppercase; font-size: .82rem }
    h1 { margin: .6rem 0 1rem; font: 500 clamp(2.4rem, 7vw, 4.5rem)/1.04 Georgia, serif; letter-spacing: -.04em }
    .intro { max-width: 39ch; color: #39544b }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.25rem; margin-top: 2rem }
    a { color: #205442; padding: .65rem 0; text-underline-offset: .25em }
    a.primary { padding: .75rem 1.2rem; background: #164b3b; color: white; text-decoration: none; border-radius: .65rem; font-weight: 700 }
    a.primary:hover { background: #25634e }
    a:focus-visible { outline: 3px solid #92541f; outline-offset: 4px }
  </style>
</head>
<body>
  <main>
    <p class="brand">Codex Prime</p>
    <h1>Espace d’édition</h1>
    <p class="intro">Ta connexion est validée. Retrouve les fiches des outils et leurs commentaires pour mettre à jour le contenu du site.</p>
    <nav aria-label="Actions">
      <a class="primary" href="/edition/session">Ouvrir les fiches et commentaires →</a>
      <a href="https://codex-prime-crl.pages.dev/">Retour au site public</a>
    </nav>
  </main>
</body>
</html>`;

export function createHandler({ identity = verifyAccess, turnstile = verifyTurnstile } = {}) { return { async fetch(request, env) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' }; const origin = request.headers.get('Origin'); const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
  try {
    if (origin && origin !== env.ALLOWED_ORIGIN) fail(403, 'Origine non autorisée.'); if (origin) { headers['Access-Control-Allow-Origin'] = origin; headers['Access-Control-Allow-Credentials'] = 'true'; headers['Access-Control-Allow-Methods'] = 'GET, PUT, POST, OPTIONS'; headers['Access-Control-Allow-Headers'] = 'Content-Type, Cf-Access-Jwt-Assertion'; } if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
      const path = new URL(request.url).pathname; const edition = path === '/edition' || path.startsWith('/edition/');
      if (path === '/api/session' && request.method === 'GET') { await identity(request.headers.get('Cf-Access-Jwt-Assertion'), env); return reply({ autorise: true }); }
    if (edition && path === '/edition/session' && request.method === 'GET') { const editor = await identity(request.headers.get('Cf-Access-Jwt-Assertion'), env); if (request.headers.get('Accept')?.includes('text/html')) return Response.redirect(`${env.ALLOWED_ORIGIN}/outils.html`, 302); return reply({ autorise: true }); }
    if (path === '/edition' || path === '/edition/') {
      await identity(request.headers.get('Cf-Access-Jwt-Assertion'), env);
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        headers.Allow = 'GET, HEAD';
        fail(405, 'Méthode non autorisée.');
      }
      return new Response(request.method === 'HEAD' ? null : editionHome, {
        headers: {
          ...headers,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
          'Referrer-Policy': 'no-referrer',
        },
      });
    }
    const routePath = edition ? path.replace(/^\/edition/, '/api') : path; const match = routePath.match(/^\/api\/outils\/(outil-\d{3})(\/commentaires)?$/); const id = match?.[1]; const isList = routePath === '/api/outils'; const isInit = routePath === '/api/initialiser'; if (!isList && !isInit && !match) fail(404, 'Route introuvable.'); if (id && (!ID.test(id) || !knownTools.has(id))) fail(404, 'Outil introuvable.');
    const allowed = isInit ? ['POST'] : isList ? ['GET'] : match[2] ? ['GET','POST'] : ['PUT']; if (!allowed.includes(request.method)) { headers.Allow = allowed.join(', '); fail(405, 'Méthode non autorisée.'); } const write = request.method !== 'GET'; const editor = (edition || write) ? await identity(request.headers.get('Cf-Access-Jwt-Assertion'), env) : null; if (!env.DATA) fail(503, 'Liaison DATA absente.');
    if (isList) { const [outils, commentaires] = await Promise.all([readAll(env.DATA, 'outils/'), readAll(env.DATA, 'commentaires/')]); return reply({ outils: outils.sort((a,b) => a.outilId.localeCompare(b.outilId)), commentaires: commentaires.sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) }); }
    const body = write ? await bodyJSON(request) : null;
    if (isInit) { await turnstile(body.turnstileToken, request, env); let created = 0; for (const tool of initialTools) { const saved = await env.DATA.put(`outils/${tool.outilId}.json`, JSON.stringify({ ...tool, typesChamps: typesChamps(tool), version: crypto.randomUUID(), updatedAt: new Date().toISOString() }), { ...options, onlyIf: { etagDoesNotMatch: '*' } }); if (saved) { created++; await recordEdition(env, editor, 'initialiser', tool.outilId); } } return reply({ crees: created, total: initialTools.length }); }
    const object = await env.DATA.get(`outils/${id}.json`); if (!object) fail(404, 'Initialise la liste avant de modifier cet outil.'); const current = await object.json();
    if (match[2]) { if (!write) return reply({ commentaires: (await readAll(env.DATA, `commentaires/${id}/`)).sort((a,b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) }); if (typeof body.texte !== 'string' || !body.texte.trim() || body.texte.length > 4000) fail(400, 'Commentaire requis (4 000 caractères maximum).'); await turnstile(body.turnstileToken, request, env); const comment = { id: crypto.randomUUID(), outilId: id, texte: body.texte.trim(), date: new Date().toISOString() }; const saved = await env.DATA.put(`commentaires/${id}/${comment.id}.json`, JSON.stringify(comment), { ...options, onlyIf: { etagDoesNotMatch: '*' } }); if (!saved) fail(409, 'Réessaye l’envoi du commentaire.'); await recordEdition(env, editor, 'commentaire', id); return reply(comment, 201); }
    let champs; try { champs = validateChamps(body.champs, current); } catch (error) { fail(400, error.message); } if (typeof body.version !== 'string' || body.version !== current.version) fail(409, 'La fiche a changé. Recharge les données avant de réessayer.'); await turnstile(body.turnstileToken, request, env); const updated = { ...current, champs, typesChamps: typesChamps(current), version: crypto.randomUUID(), updatedAt: new Date().toISOString() }; const saved = await env.DATA.put(`outils/${id}.json`, JSON.stringify(updated), { ...options, onlyIf: { etagMatches: object.etag } }); if (!saved) fail(409, 'Conflit : une autre modification vient d’être enregistrée. Recharge les données.'); await recordEdition(env, editor, 'fiche', id); return reply(updated);
  } catch (error) { if (!(error instanceof HttpError)) console.error('Erreur API', error.name); return reply({ erreur: error instanceof HttpError ? error.message : 'Erreur du stockage. Réessaye.' }, error.status || 500); }
} }; }
export default createHandler();
