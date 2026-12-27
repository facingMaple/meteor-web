(() => {
  const desktop = location.hostname === '127.0.0.1' && window.meteorDesktop?.isDesktop;
  const site = ['linfengya.cn', 'www.linfengya.cn', '43.142.241.129'].includes(location.hostname);
  if (!desktop && !(site && /^\/lx(?:\/|$)/.test(location.pathname))) return;
  const bytes = new Uint8Array(16);
  if (!globalThis.crypto?.getRandomValues) return;
  crypto.getRandomValues(bytes);
  const session = [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
  const started = performance.now();
  const ua = navigator.userAgent || '';
  const app = ua.match(/\bMeteorWebAndroid\/([0-9][A-Za-z0-9.+_-]{0,39})(?=\s|$)/i);
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const client = app ? {client_type:'android_app', app_version:app[1]}
    : {client_type:/Android/i.test(ua) ? 'android_browser' : ios ? 'ios_browser'
      : /Windows|Macintosh|X11|CrOS|Linux/i.test(ua) ? 'desktop_browser' : ua.trim() ? 'other' : 'unknown'};
  let visibleStart = document.hidden ? null : performance.now(), active = 0, interacted = false, errors = 0;
  const snapshot = () => Math.floor(active + (visibleStart === null ? 0 : (performance.now() - visibleStart) / 1000));
  const encoder = new TextEncoder();
  const additionalData = encoder.encode('yx-analytics-wire-v1');
  const base64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  let keyPromise;

  function encryptionKey() {
    if (!keyPromise) {
      keyPromise = (async () => {
        const response = await fetch('/api/analytics/key', {cache:'no-store'});
        if (!response.ok) throw new Error('Analytics key unavailable');
        const {v, spki} = await response.json();
        if (v !== 1 || typeof spki !== 'string') throw new Error('Unsupported analytics key');
        // Non-secure HTTP contexts lack SubtleCrypto. Keep the same encrypted wire format.
        if (!crypto.subtle) {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = '/lx/analytics-forge-1.4.5.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.append(script);
          });
          const f = window.forge;
          const binary = a => String.fromCharCode(...a);
          const raw = binary(crypto.getRandomValues(new Uint8Array(32)));
          const rsa = f.pki.publicKeyFromAsn1(f.asn1.fromDer(atob(spki)));
          const wrapped = rsa.encrypt(raw, 'RSA-OAEP', {
            md:f.md.sha256.create(), mgf1:{md:f.md.sha256.create()},
            seed:binary(crypto.getRandomValues(new Uint8Array(32)))
          });
          return {wrapped:btoa(wrapped), encrypt(iv, json) {
            const cipher = f.cipher.createCipher('AES-GCM', raw);
            cipher.start({iv:binary(iv), additionalData:binary(additionalData), tagLength:128});
            cipher.update(f.util.createBuffer(binary(json)));
            if (!cipher.finish()) throw new Error('Analytics encryption failed');
            return btoa(cipher.output.getBytes() + cipher.mode.tag.getBytes());
          }};
        }
        const publicKey = await crypto.subtle.importKey('spki', Uint8Array.from(atob(spki), c => c.charCodeAt(0)),
          {name:'RSA-OAEP', hash:'SHA-256'}, false, ['encrypt']);
        const raw = crypto.getRandomValues(new Uint8Array(32));
        const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
        const wrapped = await crypto.subtle.encrypt({name:'RSA-OAEP'}, publicKey, raw);
        return {key, wrapped:base64(wrapped)};
      })().catch(error => {
        keyPromise = undefined;
        throw error;
      });
    }
    return keyPromise;
  }

  const send = (event, details = {}) => {
    encryptionKey().then(async ({key, wrapped, encrypt}) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const json = encoder.encode(JSON.stringify({session, event, details:{...details, ...client}}));
      const data = encrypt ? encrypt(iv, json) : base64(await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData}, key, json));
      const body = JSON.stringify({v:1, key:wrapped, iv:base64(iv), data});
      if (event === 'activity' && navigator.sendBeacon?.('/api/analytics', new Blob([body], {type:'application/json'}))) return;
      await fetch('/api/analytics', {method:'POST', headers:{'Content-Type':'application/json'}, body, keepalive:true});
    }).catch(() => {});
  };
  // Capture before the download menu closes. Ignore hover, menu toggles and scripted clicks.
  function recordClick(e) {
    if (!e.isTrusted || (e.type === 'auxclick' && e.button !== 1)) return;
    const el = e.target.closest?.('[data-open="contact"], [data-desktop-download] a[href]');
    if (!el) return;
    if (el.matches('[data-open="contact"]')) {
      if (e.type === 'click') send('community_click');
      return;
    }
    const platform = el.dataset.platform;
    if (platform === 'win-x64') send('download_windows');
    else if (platform === 'mac-arm64') send('download_mac_arm');
    else if (platform === 'mac-x64') send('download_mac_intel');
    else if (el.matches('.desktop-download-button,.desktop-download-all')) send('releases_click');
  }
  document.addEventListener('click', recordClick, true);
  document.addEventListener('auxclick', recordClick, true);
  let source = '';
  try { source = document.referrer ? new URL(document.referrer).hostname : ''; } catch {}
  const params = new URLSearchParams(location.search);
  const channel = (params.get('utm_source') || '').replace(/[^\w.-]/g, '').slice(0, 100);
  send('page_view', {source, channel});
  let webgl = 'unknown';
  try { const canvas = document.createElement('canvas'); webgl = canvas.getContext('webgl2') || canvas.getContext('webgl') ? 'available' : 'unavailable'; } catch { webgl = 'unavailable'; }
  window.gameAnalytics = {send, elapsed: () => Math.round(performance.now() - started), webgl};
  for (const type of ['pointerdown','keydown','touchstart']) document.addEventListener(type, e => { if (!interacted && e.isTrusted) { interacted = true; send('interaction'); } }, {capture:true, passive:true});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && visibleStart !== null) { active += (performance.now() - visibleStart) / 1000; visibleStart = null; send('activity', {active_seconds:snapshot()}); }
    else if (!document.hidden && visibleStart === null) visibleStart = performance.now();
  });
  window.addEventListener('pagehide', () => send('activity', {active_seconds:snapshot()}));
  setInterval(() => { if (!document.hidden) send('activity', {active_seconds:snapshot()}); }, 60000);
  window.addEventListener('error', e => { if (errors++ < 5) send('error', {kind:e.target !== window ? 'resource' : 'javascript'}); }, true);
  window.addEventListener('unhandledrejection', () => { if (errors++ < 5) send('error', {kind:'promise'}); });
})();
