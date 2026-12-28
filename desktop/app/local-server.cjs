'use strict';

// Embedded HTTP server for the desktop client:
//   - serves the bundled `dist` tree (offline single-player / sparring)
//   - routes guestbook and analytics to the official site, rooms to the selected server
// The game itself is untouched: its relative `/api/...` calls resolve against
// this server's origin just like they do on the web deployment.

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createGunzip } = require('node:zlib');
const {PORT, VERSION, interfaces, sameNetwork} = require('./lan.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.opus': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
};

const JSON_TYPE = /^application\/(?:[a-z0-9.+-]*\+)?json\b/i;
const NDJSON_TYPE = /^application\/x-ndjson\b/i;
const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);
const API_BODY_LIMIT = 1024 * 1024;
const UPSTREAM_BODY_LIMIT = 4 * 1024 * 1024;
const UPSTREAM_HEADER_TIMEOUT_MS = 8000;
const GUESTBOOK_UNAVAILABLE = '留言服务暂时不可用，请稍后重试。';

function mimeTypeFor(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
}

function sendJson(res, status, data) {
  if (res.headersSent || res.destroyed) {
    if (!res.destroyed) res.end();
    return;
  }
  const payload = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function sendText(res, status, text, extraHeaders = {}) {
  if (res.headersSent || res.destroyed) {
    if (!res.destroyed) res.end();
    return;
  }
  const payload = Buffer.from(text);
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': payload.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(payload);
}

function parseRange(header, size) {
  if (typeof header !== 'string') return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return null;
  let start;
  let end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return { invalid: true };
  }
  if (start >= size) return { invalid: true };
  return { start, end: Math.min(end, size - 1) };
}

const PACKED_MODEL = /^\/assets\/enhanced\/[a-z0-9_-]+\/(?:mesh|fit)\.json$/;

function modelEncoding(header = '') {
  const weights = new Map();
  for (const part of header.toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map(token => token.trim());
    const q = params.find(param => param.startsWith('q='));
    const weight = q ? Number(q.slice(2)) : 1;
    if (weight >= 0 && weight <= 1) weights.set(name, weight);
  }
  const gzip = weights.get('gzip') ?? weights.get('*') ?? 0;
  const identity = weights.get('identity');
  if (gzip > 0 && gzip >= (identity ?? 0)) return 'gzip';
  if ((identity ?? weights.get('*')) === 0) return null;
  return 'identity';
}

// The release keeps a single lossless copy. Only the JSON URL negotiates
// encoding. Direct .gz requests (including the animation pack) stay binary.
async function servePackedModel(req, res, name, lookup, versionTag) {
  // Ignore stale compression sidecars left behind after removing a bundle.
  // The model and its manifest can come from different layers.
  const [source, manifest] = await Promise.all([
    lookup(name + '.gz'),
    lookup(path.posix.join(path.posix.dirname(name), 'manifest.json')),
  ]);
  if (!source?.info.isFile() || !manifest?.info.isFile()) return sendText(res, 404, '文件不存在');
  const { info, target } = source;
  const encoding = modelEncoding(req.headers['accept-encoding']);
  if (!encoding) return sendText(res, 406, '不支持的资源编码', { Vary: 'Accept-Encoding' });
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}-${encoding}${versionTag}"`;
  const headers = { Vary: 'Accept-Encoding', ETag: etag, 'Cache-Control': versionTag ? 'no-cache' : 'public, max-age=3600' };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    return res.end();
  }
  // A partial gzip member cannot be decoded as a complete model.
  headers['Accept-Ranges'] = 'none';
  headers['Content-Type'] = mimeTypeFor(name);
  headers['X-Content-Type-Options'] = 'nosniff';
  if (encoding === 'gzip') {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = info.size;
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(target);
  return encoding === 'gzip' ? pipeline(stream, res) : pipeline(stream, createGunzip(), res);
}

function createStaticHandler({ root, gameOverlay }) {
  const rootResolved = path.resolve(root);
  // Keep a single resource version for the server's lifetime. Revalidate even
  // bundled assets, since the next launch may replace or remove them.
  const versionTag = gameOverlay ? '-v' + encodeURIComponent(gameOverlay.version) : '';
  const overlayRoot = gameOverlay?.files.size ? fs.realpathSync(gameOverlay.root) : null;

  async function lookup(name) {
    if (gameOverlay?.deleted.has(name)) return null;
    const patched = gameOverlay?.files.has(name);
    const base = patched ? overlayRoot : rootResolved;
    const prefix = base.endsWith(path.sep) ? base : base + path.sep;
    let target = path.resolve(base, './' + name);
    if (!target.startsWith(prefix)) return null;
    try {
      // A missing or invalid listed replacement must never expose stale bytes.
      if (patched) {
        target = await fsp.realpath(target);
        if (!target.startsWith(prefix)) return null;
      }
      return { target, info: await fsp.stat(target) };
    } catch {
      return null;
    }
  }

  return async function handleStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, '只支持 GET / HEAD 请求', { Allow: 'GET, HEAD' });
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      sendText(res, 400, '地址编码无效');
      return;
    }
    if (pathname.includes('\0') || pathname.includes('\\')) {
      sendText(res, 400, '地址无效');
      return;
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const relative = path.posix.normalize(`/${pathname}`);
    if (relative.startsWith('/..')) {
      sendText(res, 403, '禁止访问');
      return;
    }
    const name = relative.slice(1);
    const model = PACKED_MODEL.test(relative) && !gameOverlay?.files.has(name);
    // A newly packed model takes priority over an older plain JSON copy.
    if (model && gameOverlay?.files.has(name + '.gz')) {
      return servePackedModel(req, res, name, lookup, versionTag);
    }
    let resource = await lookup(name);
    if (!resource && model && !gameOverlay?.deleted.has(name)) {
      return servePackedModel(req, res, name, lookup, versionTag);
    }
    const index = name + '/index.html';
    if (resource?.info.isDirectory() || (!resource && gameOverlay?.files.has(index))) resource = await lookup(index);
    if (!resource?.info.isFile()) return sendText(res, 404, '文件不存在');
    const { target, info } = resource;

    const isHtml = target.toLowerCase().endsWith('.html');
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}${versionTag}"`;
    const cacheControl = isHtml || versionTag ? 'no-cache' : 'public, max-age=3600';
    const baseHeaders = {
      'Content-Type': mimeTypeFor(target),
      'Cache-Control': cacheControl,
      'ETag': etag,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
    };
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { 'Cache-Control': cacheControl, 'ETag': etag });
      res.end();
      return;
    }

    let status = 200;
    let start = 0;
    let end = info.size - 1;
    const headers = { ...baseHeaders };
    const range = parseRange(req.headers.range, info.size);
    if (range && range.invalid) {
      res.writeHead(416, { 'Content-Range': `bytes */${info.size}`, 'Cache-Control': cacheControl });
      res.end();
      return;
    }
    if (range) {
      status = 206;
      start = range.start;
      end = range.end;
      headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`;
    }
    headers['Content-Length'] = Math.max(0, end - start + 1);
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || info.size === 0) {
      res.end();
      return;
    }
    const stream = fs.createReadStream(target, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}

function describeNetworkError(error, url) {
  const code = error && error.code;
  const suffix = '单机任务与自由演武可离线游玩。';
  if (code === 'ETIMEDOUT' || (error && error.timeout)) return `连接联机服务器超时（${url.host}），请检查网络后重试。${suffix}`;
  if (code === 'ECONNREFUSED') return `联机服务器拒绝连接（${url.host}），房间服务可能未启动。${suffix}`;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return `无法解析联机服务器地址（${url.host}），请检查网络。${suffix}`;
  if (code === 'ECONNRESET' || code === 'EPIPE') return `与联机服务器的连接被中断（${url.host}），请稍后重试。${suffix}`;
  return `无法连接联机服务器（${url.host}${code ? ` · ${code}` : ''}）。${suffix}`;
}

function readStream(stream, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };
    stream.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        stream.destroy();
        finish(reject, new Error('响应过大'));
        return;
      }
      chunks.push(chunk);
    });
    stream.on('end', () => finish(resolve, Buffer.concat(chunks)));
    stream.on('error', (error) => finish(reject, error));
    stream.on('aborted', () => finish(reject, new Error('连接中断')));
    stream.on('close', () => finish(reject, new Error('连接提前关闭')));
  });
}

function sendUpstream(url, { method, headers, body, timeoutMs = UPSTREAM_HEADER_TIMEOUT_MS }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? https : http;
    let settled = false;
    const request = transport.request(url, { method, headers }, (upstream) => {
      settled = true;
      clearTimeout(timer);
      resolve({ request, upstream });
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const error = new Error('连接联机服务器超时');
      error.code = 'ETIMEDOUT';
      request.destroy(error);
      reject(error);
    }, timeoutMs);
    request.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    if (body && body.length) request.write(body);
    request.end();
  });
}

function createApiProxy({ getRemoteServer, lan }) {
  // Remember where a configured base (e.g. the HTTPS domain) redirects so later
  // room polls skip the extra redirect hop.
  const baseCache = new Map();
  // Enumerating Windows adapters on every combat frame is expensive.
  let adapters = [], refreshAt = 0;
  function localPeer(address) {
    if (Date.now() >= refreshAt) {
      adapters = interfaces();
      refreshAt = Date.now() + 1000;
    }
    return adapters.some(n => sameNetwork(address, n));
  }

  function configuredBase() {
    let raw = '';
    try {
      raw = String(getRemoteServer() || '').trim();
    } catch {
      raw = '';
    }
    if (!raw || /^(off|none|local)$/i.test(raw)) {
      return { error: '未配置联机服务器地址（settings.json 的 remoteServer）。单机任务与自由演武可离线游玩。', status: 503 };
    }
    let url;
    try {
      url = new URL(raw);
    } catch {
      return { error: '联机服务器地址格式无效，请检查 settings.json 的 remoteServer。', status: 503 };
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      return { error: '联机服务器地址只支持 http 或 https。', status: 503 };
    }
    url.search = '';
    url.hash = '';
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    return { base: url };
  }

  return async function handleApi(req, res, url) {
    const origin = req.headers.origin;
    if (origin) {
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {}
      if (originHost !== req.headers.host) {
        sendJson(res, 403, { error: '不允许跨站请求' });
        return;
      }
    }

    let relative = path.posix.normalize(`/${url.pathname}`);
    if (!relative.startsWith('/api/') || relative.includes('/../')) {
      sendJson(res, 404, { error: '接口不存在' });
      return;
    }
    let peer, hostKey;
    if (relative.startsWith('/api/lan/')) {
      if (!lan || req.headers.host !== '127.0.0.1:' + req.socket.localPort ||
          req.headers['x-meteor-client'] !== 'desktop' || url.search) {
        return sendJson(res,403,{error:'仅允许本机桌面客户端使用局域网功能'});
      }
      if (relative==='/api/lan/discover' && req.method==='POST') {
        refreshAt = 0;
        return sendJson(res,200,await lan.find());
      }
      const route = relative.match(/^\/api\/lan\/([0-9.]+)\/rooms\/(create|list|join|[0-9A-F]{6}\/(events|loadout|sync|loaded|start|ready|team|leave|rematch))$/);
      if (!route || !localPeer(route[1])) {
        return sendJson(res,400,{error:'请输入与本机同网段的房主 IPv4 地址'});
      }
      peer = route[1];
      relative = '/api/rooms/'+route[2];
      if (req.method !== (relative.endsWith('/events')?'GET':'POST')) return sendJson(res,405,{error:'请求方式错误'});
    }
    const analytics = relative === '/api/analytics' || relative === '/api/analytics/key';
    // Guestbook and analytics live at the site root. Keep them independent of
    // custom room hosts, their /lx prefix, redirects and room credentials.
    const guestbook = /^\/api\/messages(?:\/[0-9]+\/like)?$/.test(relative);
    const siteApi = analytics || guestbook;
    const config = peer ? {base:new URL('http://'+peer+':'+PORT+'/')} : siteApi ? {base:new URL('https://www.linfengya.cn/')} : configuredBase();
    if (config.error) {
      sendJson(res, config.status, { error: config.error });
      return;
    }
    const memoryKey = config.base.href;
    const knownBase = !peer && !siteApi && baseCache.get(memoryKey);
    let effectiveBase;
    try {
      effectiveBase = new URL(knownBase || config.base.href);
    } catch {
      effectiveBase = config.base;
    }
    let current = new URL(`${relative.slice(1)}${url.search}`, effectiveBase);
    if (!['http:', 'https:'].includes(current.protocol)) {
      sendJson(res, 503, { error: '联机服务器跳转到了不支持的地址。' });
      return;
    }

    let body = Buffer.alloc(0);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const chunks = [];
      let size = 0;
      try {
        for await (const chunk of req) {
          size += chunk.length;
          if (size > API_BODY_LIMIT) {
            sendJson(res, 413, { error: '请求过大' });
            return;
          }
          chunks.push(chunk);
        }
      } catch {
        return;
      }
      body = Buffer.concat(chunks);
    }

    if (peer && relative==='/api/rooms/create') {
      try { hostKey = await lan.host(peer); }
      catch (error) {
        return sendJson(res,503,{error:error.code==='EADDRINUSE'?'局域网端口 47177 已占用，请先退出旧房间':'无法创建局域网房间，请检查网络权限和本机网卡。'+error.message});
      }
    }
    const method = req.method === 'HEAD' ? 'GET' : (req.method || 'POST');
    let result = null;
    for (let hop = 0; hop <= 3; hop += 1) {
      const headers = {
        Accept: req.headers.accept || 'application/json, text/plain, */*',
        'Accept-Encoding': relative.endsWith('/events') && /\bgzip\b/i.test(req.headers['accept-encoding']||'') ? 'gzip' : 'identity',
        'User-Agent': analytics ? `MeteorSwordDesktop/${require('./package.json').version} (${process.platform})` : 'MeteorSwordDesktop',
        ...(peer ? {'X-Meteor-LAN':VERSION} : {Origin:current.origin}),
        ...(hostKey ? {'X-Meteor-Host':hostKey} : {}),
      };
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
      if (!siteApi && req.headers.authorization) headers.Authorization = req.headers.authorization;
      if (body.length || method === 'POST') headers['Content-Length'] = String(body.length);
      try {
        result = await sendUpstream(current, { method, headers, body, timeoutMs:peer?3600:undefined });
      } catch (error) {
        if (hostKey && lan.key===hostKey) lan.close();
        if (guestbook) return sendJson(res, 502, { error: GUESTBOOK_UNAVAILABLE });
        sendJson(res, 502, { error: peer?'无法连接房主，请确认同一局域网、房间仍开启，并允许游戏访问专用网络。':describeNetworkError(error, current) });
        return;
      }
      const { upstream } = result;
      const status = upstream.statusCode || 502;
      if (peer && REDIRECT_STATUS.has(status)) {
        upstream.resume();
        return sendJson(res,502,{error:'局域网房间地址无效'});
      }
      if (!siteApi && REDIRECT_STATUS.has(status) && upstream.headers.location && hop < 3) {
        upstream.resume();
        let next;
        try {
          next = new URL(upstream.headers.location, current);
        } catch {
          break;
        }
        if (!['http:', 'https:'].includes(next.protocol)) break;
        if (status === 303 && method !== 'GET') {
          // 303 turns the follow-up into a GET; our API only uses GET for /events.
          sendJson(res, 502, { error: '联机服务器返回了不支持的跳转。' });
          return;
        }
        // A redirect that keeps our API path on another origin/prefix reveals the
        // effective room server; cache it so polling does not pay the extra hop.
        if (hop === 0 && next.pathname.endsWith(relative)) {
          try {
            const resolvedBase = new URL(next.href);
            resolvedBase.pathname = resolvedBase.pathname.slice(0, resolvedBase.pathname.length - relative.length) || '/';
            if (!resolvedBase.pathname.endsWith('/')) resolvedBase.pathname += '/';
            resolvedBase.search = '';
            resolvedBase.hash = '';
            if (['http:', 'https:'].includes(resolvedBase.protocol)) baseCache.set(memoryKey, resolvedBase.href);
          } catch {}
        }
        current = next;
        continue;
      }
      break;
    }
    if (!result) {
      sendJson(res, 502, { error: '联机服务器跳转次数过多。' });
      return;
    }

    const { request: upstreamRequest, upstream } = result;
    const status = upstream.statusCode || 502;
    const upstreamType = String(upstream.headers['content-type'] || '');
    const isJson = JSON_TYPE.test(upstreamType);
    if (guestbook && (!isJson || REDIRECT_STATUS.has(status))) {
      upstream.resume();
      return sendJson(res, 502, { error: GUESTBOOK_UNAVAILABLE });
    }
    const isNdjson = NDJSON_TYPE.test(upstreamType);
    const eventsEndpoint = req.method === 'GET' && /\/events$/.test(relative);

    if (status >= 200 && status < 300 && (isNdjson || (eventsEndpoint && /json|event-stream/i.test(upstreamType)))) {
      const headers = {
        ...(upstream.headers['content-encoding']==='gzip'?{'Content-Encoding':'gzip'}:{}),
        'Content-Type': upstreamType || 'application/x-ndjson',
        'Cache-Control': 'no-store, no-transform',
        'X-Accel-Buffering': 'no',
        'X-Content-Type-Options': 'nosniff',
      };
      res.writeHead(status, headers);
      res.flushHeaders();
      upstream.on('data', () => {});
      upstream.on('error', () => res.destroy());
      upstream.on('end', () => res.end());
      res.on('close', () => upstreamRequest.destroy());
      upstream.pipe(res, { end: false });
      return;
    }

    let payload;
    try {
      payload = await readStream(upstream, UPSTREAM_BODY_LIMIT);
    } catch {
      sendJson(res, 502, { error: guestbook ? GUESTBOOK_UNAVAILABLE : '联机服务器响应中断，请稍后重试。单机任务与自由演武可离线游玩。' });
      return;
    }

    if (hostKey && lan.key===hostKey && status!==200) lan.close();
    if (peer && peer===lan.address && relative.endsWith('/leave') && status===200 &&
        req.headers.authorization==='Bearer '+lan.hostToken) lan.close();
    if (hostKey && status===200 && isJson && lan.key===hostKey) lan.hostToken=JSON.parse(payload).token;
    if (isJson) {
      res.writeHead(status, {
        'Content-Type': upstreamType || 'application/json; charset=utf-8',
        'Content-Length': payload.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(payload);
      return;
    }

    // Upstream answered with HTML/text: the deployment is static-only or the
    // room API is not reachable. Translate it into a message the lobby shows.
    const suffix = '单机任务与自由演武可离线游玩。';
    let message;
    if (status === 404) message = `联机服务未开启：服务器没有提供房间接口（HTTP 404）。${suffix}`;
    else if (status >= 200 && status < 300) message = '联机接口返回了网页而不是房间数据，请检查联机服务器地址或反向代理配置。';
    else message = `联机服务器暂时不可用（HTTP ${status}）。${suffix}`;
    sendJson(res, 502, { error: message });
  };
}

function createLocalServer({ root, gameOverlay, getRemoteServer, lan }) {
  const handleStatic = createStaticHandler({ root, gameOverlay });
  const handleApi = createApiProxy({ getRemoteServer, lan });
  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      sendText(res, 400, '请求地址无效');
      return;
    }
    const work = url.pathname.startsWith('/api/') ? handleApi(req, res, url) : handleStatic(req, res, url);
    Promise.resolve(work).catch((error) => {
      if (process.env.METEOR_DESKTOP_DEBUG) console.error('[local-server]', error);
      if (res.headersSent) res.destroy();
      else sendText(res, 500, '本地服务内部错误');
    });
  });
  // Room event streams are long-lived; never time them out server-side.
  server.requestTimeout = 0;
  server.headersTimeout = 60000;
  server.keepAliveTimeout = 65000;
  return server;
}

function listenOnce(server, port, host) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function startLocalServer({ root, gameOverlay, getRemoteServer, lan, preferredPort = 0, host = '127.0.0.1', logger = console } = {}) {
  const server = createLocalServer({ root, gameOverlay, getRemoteServer, lan });
  const attempts = preferredPort > 0 ? [preferredPort, preferredPort + 1, preferredPort + 2, 0] : [0];
  let port = null;
  let lastError = null;
  for (const candidate of attempts) {
    try {
      port = await listenOnce(server, candidate, host);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') break;
    }
  }
  if (port == null) throw lastError || new Error('无法启动本地游戏服务');
  if (logger && typeof logger.log === 'function') {
    logger.log(`[meteor-desktop] 本地游戏服务：http://${host}:${port}/ （资源目录：${root}）`);
  }
  return {
    server,
    port,
    url: `http://${host}:${port}/`,
    close: () => new Promise((resolve) => {
      lan?.close();
      server.closeAllConnections?.();
      server.close(() => resolve());
      setTimeout(resolve, 500).unref?.();
    }),
  };
}

module.exports = {
  MIME_TYPES,
  mimeTypeFor,
  createStaticHandler,
  createApiProxy,
  createLocalServer,
  startLocalServer,
  parseRange,
};
