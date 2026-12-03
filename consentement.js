/* Panneau autonome : aucun appel réseau avant un accord explicite. */
(() => {
  if (location.hostname === 'codex-prime-crl.pages.dev') document.querySelectorAll('[data-consent-href="/api/connexion"]').forEach(link => { link.dataset.consentHref = 'https://formation.75000dia.workers.dev/edition/session'; });
  'use strict';
  const VERSION = '2026-12-03';
  const KEY = 'codex-prime-consentement';
  const USAGE = 'gestion-locative';
  const sixMonths = date => {
    const end = new Date(date);
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 6);
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, last));
    return end;
  };
  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      const date = new Date(value.date), limit = new Date(value.expiration);
      if (value.version !== VERSION || typeof value.usages?.[USAGE] !== 'boolean' ||
          !Number.isFinite(date.getTime()) || !Number.isFinite(limit.getTime()) ||
          date > new Date() || limit <= new Date() || limit <= date || limit > sixMonths(date)) return null;
      return value;
    } catch { return null; }
  }
  let choice = read();
  let timer;
  let started = false;
  let returnFocus;
  const allowed = () => choice?.usages[USAGE] === true && new Date(choice.expiration) > new Date();
  const dialog = document.createElement('dialog');
  dialog.id = 'consentement';
  dialog.setAttribute('aria-labelledby', 'consentement-title');
  dialog.setAttribute('aria-describedby', 'consentement-description');
  dialog.innerHTML = `<h2 id="consentement-title">Paramétrer vos choix</h2>
    <p id="consentement-description">Autorisez-vous les services de suivi de gestion locative ? <a href="cookies.html">En savoir plus sur les cookies</a>.</p>
    <div id="consentement-premier" class="consentement-actions">
      <button type="button" data-action="refuser" autofocus>Tout refuser</button>
      <button type="button" data-action="personnaliser">Personnaliser</button>
      <button type="button" data-action="accepter">Tout accepter</button>
    </div>
    <form id="consentement-personnaliser" hidden>
      <label class="consentement-usage" for="consentement-gestion">Suivi de gestion locative
        <span><input id="consentement-gestion" type="checkbox" role="switch" aria-describedby="consentement-etat"> <span id="consentement-etat">Non</span></span>
      </label>
      <button type="submit">Enregistrer mes choix</button>
    </form>`;
  document.body.append(dialog);
  const first = dialog.querySelector('#consentement-premier');
  const form = dialog.querySelector('form');
  const toggle = dialog.querySelector('input');
  const state = dialog.querySelector('#consentement-etat');
  const status = document.createElement('p');
  status.className = 'consentement-status'; status.setAttribute('role', 'status');
  document.querySelector('.site-footer')?.append(status);
  function open(personal = false) {
    if (!dialog.open) returnFocus = document.activeElement;
    first.hidden = personal; form.hidden = !personal;
    toggle.checked = allowed(); state.textContent = toggle.checked ? 'Oui' : 'Non';
    if (!dialog.open) dialog.showModal();
    (personal ? toggle : first.querySelector('button')).focus();
  }
  const videos = [...document.querySelectorAll('template[data-consent-video]')].map(template => {
    const container = document.createElement('div');
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = 'Afficher la vidéo';
    const content = document.createElement('div');
    container.append(button, content); template.after(container);
    button.addEventListener('click', () => {
      if (!allowed()) { open(true); return; }
      content.replaceChildren(template.content.cloneNode(true)); button.hidden = true;
    });
    return { button, content };
  });
  function sync() {
    clearTimeout(timer);
    if (choice) timer = setTimeout(expire, Math.min(2147483647, Math.max(0, new Date(choice.expiration) - new Date())));
    const yes = allowed();
    document.querySelectorAll('[data-consent-href]').forEach(link => {
      link.setAttribute('href', yes ? link.dataset.consentHref : 'cookies.html');
      link.setAttribute('aria-disabled', String(!yes));
    });
    document.querySelectorAll('[data-consent-control]').forEach(button => { button.disabled = !yes; });
    if (!yes) videos.forEach(({button, content}) => { content.replaceChildren(); button.hidden = false; });
    window.dispatchEvent(new CustomEvent('consentement-change', { detail: { autorise: yes } }));
    if (yes && !started) {
      started = true;
      // Templates are inert, including scripts: activation happens only here.
      (async () => {
        for (const source of document.querySelectorAll('template[data-consent-service="gestion-locative"]')) {
          for (const element of source.content.querySelectorAll('script')) {
          if (!allowed()) return;
          const script = document.createElement('script');
          for (const attr of element.attributes) script.setAttribute(attr.name, attr.value);
          script.textContent = element.textContent;
          // Keep the configuration before the application, as in the original page.
          if (!script.type && script.src) script.async = false;
          await new Promise(resolve => {
            script.onload = resolve; script.onerror = resolve;
            document.body.append(script);
            if (!script.src && script.type !== 'module') resolve();
          });
          }
        }
      })();
    } else if (!yes && started) {
      // Unload already executed third-party code and the connected application.
      location.reload();
    }
  }
  function expire() {
    if (choice && new Date(choice.expiration) > new Date()) { sync(); return; }
    choice = null;
    try { localStorage.removeItem(KEY); } catch { /* Storage may be disabled. */ }
    sync(); open();
  }
  function save(yes) {
    const now = new Date();
    choice = { version: VERSION, date: now.toISOString(), expiration: sixMonths(now).toISOString(), usages: { [USAGE]: yes } };
    try { localStorage.setItem(KEY, JSON.stringify(choice)); status.textContent = 'Vos choix sont enregistrés pour six mois maximum.'; }
    catch { status.textContent = 'Le stockage est indisponible : vos choix valent pour cette page seulement.'; }
    dialog.close(); returnFocus?.focus(); sync();
  }
  dialog.querySelector('[data-action="refuser"]').addEventListener('click', () => save(false));
  dialog.querySelector('[data-action="accepter"]').addEventListener('click', () => save(true));
  dialog.querySelector('[data-action="personnaliser"]').addEventListener('click', () => open(true));
  toggle.addEventListener('change', () => { state.textContent = toggle.checked ? 'Oui' : 'Non'; });
  form.addEventListener('submit', event => { event.preventDefault(); save(toggle.checked); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); save(false); });
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-consent-open], [data-consent-href]');
    if (!link || (link.hasAttribute('data-consent-href') && allowed())) return;
    event.preventDefault(); open();
  });
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    choice = read(); sync(); if (!choice) open();
  });
  window.addEventListener('pageshow', () => {
    choice = read(); sync(); if (!choice) open();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && choice && new Date(choice.expiration) <= new Date()) expire(); });
  window.Consentement = Object.freeze({ autorise: usage => usage === USAGE && allowed(), ouvrir: open });
  sync(); if (!choice) open();
})();
