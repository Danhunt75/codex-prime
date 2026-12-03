import assert from 'node:assert/strict';
import test from 'node:test';
import { CompactSign, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { verifyAccess } from '../index.js';

const env = { ACCESS_TEAM_DOMAIN: 'codex-prime-crl-pages.cloudflareaccess.com', ACCESS_AUD: 'aud-edition' };
let sign, keys;
test.before(async () => { const pair = await generateKeyPair('RS256'); sign = pair.privateKey; const jwk = await exportJWK(pair.publicKey); jwk.kid = 'edition-test'; keys = createLocalJWKSet({ keys: [jwk] }); });
async function token(claims = {}) { const now = Math.floor(Date.now() / 1000); const payload = { iss: `https://${env.ACCESS_TEAM_DOMAIN}`, aud: env.ACCESS_AUD, sub: 'user-1', email: '75000dia@gmail.com', iat: now, exp: now + 300, ...claims }; return new CompactSign(new TextEncoder().encode(JSON.stringify(payload))).setProtectedHeader({ alg: 'RS256', kid: 'edition-test' }).sign(sign); }
test('sans jeton : 401', async () => assert.rejects(() => verifyAccess(null, env, keys), e => e.status === 401));
test('faux jeton : 401', async () => assert.rejects(() => verifyAccess('x.y.z', env, keys), e => e.status === 401));
test('mauvaise audience : 401', async () => { const t = await token({ aud: 'other' }); await assert.rejects(() => verifyAccess(t, env, keys), e => e.status === 401); });
test('jeton périmé : 401', async () => { const t = await token({ exp: Math.floor(Date.now() / 1000) - 1 }); await assert.rejects(() => verifyAccess(t, env, keys), e => e.status === 401); });
test('bon jeton : identité retournée', async () => assert.equal((await verifyAccess(await token(), env, keys)).email, '75000dia@gmail.com'));
