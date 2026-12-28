import {NetworkRooms} from './dist/network-rooms.js';
export {NetworkRooms};
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createGunzip,createGzip,gzip, brotliCompress, constants as zlibConstants} from 'node:zlib';
import {promisify} from 'node:util';
const gzipAsync=promisify(gzip), brotliAsync=promisify(brotliCompress);
import {dirname,resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.bmp':'image/bmp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav','.avif':'image/avif','.woff2':'font/woff2','.webp':'image/webp','.mjs':'text/javascript; charset=utf-8','.txt':'text/plain; charset=utf-8','.md':'text/plain; charset=utf-8'};
// Compressing already-compressed images wastes CPU for nothing.
const incompressible=new Set(['.png','.jpg','.jpeg','.webp','.avif','.mp3','.wav','.bmp','.gif','.zip','.br','.gz','.woff2']);
// This project's native data (.amb/.pos/.pst/.gmc/.gmb) is dense numeric text:
// it shrinks 3-4x, which matters a lot on a 3 Mbit link.
const compressibleExtra=new Set(['.amb','.pos','.pst','.gmc','.gmb','.bnc','.skc','.ef','.des','.map','.bin']);
const shouldCompress=path=>{const ext=extname(path).toLowerCase();return !incompressible.has(ext)&&(
  ['.html','.js','.mjs','.css','.json','.svg','.txt','.md'].includes(ext)||compressibleExtra.has(ext)||types[ext]?.startsWith('text/'));};
// Compressed bodies are cached by path+mtime so repeat requests skip zlib.
const encodedCache=new Map(),ENCODED_CACHE_MAX=64;
function acceptedEncodings(header) {
  const weights = new Map();
  for (const entry of String(header || '').toLowerCase().split(',')) {
    const [name, ...parameters] = entry.trim().split(';');
    const q = parameters.map(value => value.trim()).find(value => value.startsWith('q='));
    const weight = q === undefined ? 1 : Number(q.slice(2));
    if (Number.isFinite(weight) && weight >= 0 && weight <= 1) weights.set(name.trim(), weight);
  }
  return ['br', 'gzip'].map(name => ({ name, weight: weights.get(name) ?? weights.get('*') ?? 0 }))
    .filter(entry => entry.weight > 0).sort((a, b) => b.weight - a.weight).map(entry => entry.name);
}
async function encodeOnce(key,body,encoding){
  const hit=encodedCache.get(key);
  if(hit)return hit;
  const output=encoding==='br'
    ? await brotliAsync(body,{params:{[zlibConstants.BROTLI_PARAM_QUALITY]:5,[zlibConstants.BROTLI_PARAM_SIZE_HINT]:body.length}})
    : await gzipAsync(body,{level:6});
  if(encodedCache.size>=ENCODED_CACHE_MAX)encodedCache.delete(encodedCache.keys().next().value);
  encodedCache.set(key,output);
  return output;
}
// Standalone web deployments can install ws. Keep packaged/offline servers
// and authenticated desktop proxies on their original HTTP paths.
import {createRequire} from 'node:module';
let WebSocketServer;
try { ({WebSocketServer}=createRequire(import.meta.url)('ws')); }
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}

function attachRoomSockets(server,rooms){
  const sockets=new WebSocketServer({noServer:true,maxPayload:262144,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    const match=/^\/api\/rooms\/([A-F0-9]{6})\/socket$/.exec(req.url);
    const host=req.headers.host, origin=req.headers.origin;
    if(!match||!host||!(origin==='http://'+host||origin==='https://'+host))return socket.destroy();
    sockets.handleUpgrade(req,socket,head,ws=>{
      const code=match[1];
      // A pair may spend minutes choosing equipment before the first tick.
      // Browser pong replies also let us reap abandoned subscriptions.
      let credential,unsubscribe,heartbeat,alive=true;
      ws.on('pong',()=>{alive=true;});
      const authorize=setTimeout(()=>ws.terminate(),3000);
      const cleanup=()=>{clearTimeout(authorize);clearInterval(heartbeat);unsubscribe?.();unsubscribe=null;};
      ws.on('close',cleanup);
      ws.on('error',()=>{cleanup();ws.terminate();});
      function send(message){
        if(ws.readyState!==1)return;
        if(ws.bufferedAmount>262144){ws.terminate();return;}
        ws.send(JSON.stringify(message));
      }
      function push(){
        try{send({id:0,...rooms.request(code,credential,'sync',{}, {touch:false})});}
        catch{cleanup();ws.close(1008);}
      }
      ws.on('message',(raw,binary)=>{
        if(binary||ws.readyState!==1)return ws.close(1008);
        let message;
        try{message=JSON.parse(raw.toString());}catch{return ws.close(1008);}
        if(!credential){
          if(typeof message?.token!=='string'||message.token.length!==40)return ws.close(1008);
          credential=message.token;
          try{unsubscribe=rooms.subscribe(code,credential,push);}catch{return ws.close(1008);}
          clearTimeout(authorize);
          heartbeat=setInterval(()=>{
            if(!alive)return ws.terminate();
            if(ws.readyState===1){alive=false;ws.ping();}
          },15000);
          heartbeat.unref();
          push();
          return;
        }
        const {id,data}=message||{};
        if(!Number.isSafeInteger(id)||id<1||!data||typeof data!=='object'||Array.isArray(data))return ws.close(1008);
        try{send({id,result:rooms.request(code,credential,'sync',data)});}
        catch(error){send({id,error:error.status?error.message:'联机同步失败',status:error.status||500});}
      });
    });
  });
  server.on('close',()=>{
    for(const ws of sockets.clients)ws.terminate();
    sockets.close();
  });
}

export function createNetworkServer({rooms=new NetworkRooms(),allowRequest,root=fileURLToPath(new URL('./dist/',import.meta.url))}={}){
  const encodedFrames=new WeakMap();
  function streamPacket(packet){
    const {frame,...metadata}=packet;
    if(!frame)return JSON.stringify(packet)+'\n';
    let encoded=encodedFrames.get(frame);
    if(encoded===undefined){encoded=JSON.stringify(frame);encodedFrames.set(frame,encoded);}
    return JSON.stringify(metadata).slice(0,-1)+',"frame":'+encoded+'}\n';
  }
  const useSockets=WebSocketServer&&!allowRequest;
  const server=http.createServer(async(req,res)=>{
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
    try{
      const url=new URL(req.url,'http://localhost');
      if(allowRequest && !allowRequest(req,url))fail('请求未获允许',403);
      if(url.pathname.startsWith('/api/')){
        const events=url.pathname.match(/^\/api\/rooms\/([A-F0-9]{6})\/events$/);
        if(events&&req.method==='GET'){
          if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)fail('不允许跨站请求',403);
          const code=events[1],credential=req.headers.authorization?.replace(/^Bearer /,'');
          const zipped=/\bgzip\b/i.test(req.headers['accept-encoding']||'');
          const output=zipped?createGzip({level:3,flush:zlibConstants.Z_SYNC_FLUSH}):res;
          let blocked=false,dirty=false,heartbeat,unsubscribe;
          const cleanup=()=>{clearInterval(heartbeat);unsubscribe?.();if(zipped)output.destroy();};
          const send=()=>{
            if(res.destroyed)return;if(blocked){dirty=true;return;}
            try{const result=rooms.request(code,credential,'sync',{}, {touch:false});blocked=!output.write(streamPacket(result));}
            catch(error){output.end(JSON.stringify({error:error.status?error.message:'实时连接已断开'})+'\n');clearInterval(heartbeat);unsubscribe?.();}
          };
          unsubscribe=rooms.subscribe(code,credential,send);
          req.socket.setNoDelay(true);
          if(zipped){res.setHeader('Content-Encoding','gzip');output.on('error',()=>res.destroy());output.pipe(res);}
          res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'});res.flushHeaders();
          res.on('close',cleanup);output.on('drain',()=>{blocked=false;if(dirty){dirty=false;send();}});
          heartbeat=setInterval(()=>{if(blocked){res.destroy();cleanup();}else output.write('\n');},5000);heartbeat.unref();send();return;
        }
        if(req.method!=='POST')fail('只接受POST',405);if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)fail('不允许跨站请求',403);
        let raw='',size=0;for await(const chunk of req){size+=chunk.length;if(size>262144)fail('请求过大',413);raw+=chunk;}let data;try{data=JSON.parse(raw||'{}');}catch{fail('JSON无效');}
        let result;if(url.pathname==='/api/rooms/list')result=rooms.list();else if(url.pathname==='/api/rooms/create')result=rooms.create(data.name,data);else if(url.pathname==='/api/rooms/join')result=rooms.join(String(data.code||'').toUpperCase(),data.name,data.selection);else{const match=url.pathname.match(/^\/api\/rooms\/([A-F0-9]{6})\/(loadout|ready|start|loaded|sync|leave|team|rematch)$/);if(!match)fail('接口不存在',404);result=rooms.request(match[1],req.headers.authorization?.replace(/^Bearer /,''),match[2],data);}
        if(useSockets&&result.token)result.syncSocket=1;
        json(200,result);return;

      }
      if(!['GET','HEAD'].includes(req.method))fail('方法不允许',405);
      const target=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!target.startsWith(root.endsWith(sep)?root:root+sep))fail('禁止访问',403);
      let info, path = target;
      try {
        info = await stat(target);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        // A clean checkout has no local tools, even if a debug URL was shared.
        if (url.pathname === '/debugger/tools.js') {
          res.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'no-store'});
          res.end(req.method === 'HEAD' ? undefined : 'export {};');
          return;
        }
        // Offline builds only store the gzip representation of these two
        // files. Never revive a removed asset from an orphaned sidecar.
        if (!/^\/assets\/enhanced\/[a-z0-9_-]+\/(?:mesh|fit)\.json$/.test(url.pathname)) throw error;
        if (!(await stat(resolve(dirname(target), 'manifest.json'))).isFile()) throw error;
        path = target + '.gz';
        info = await stat(path);
      }
      if (!info.isFile()) fail('文件不存在',404);
      const mime=types[extname(target)]||'application/octet-stream';
      const isHtml=extname(target).toLowerCase()==='.html';
      const packed = path !== target;
      const compressible = packed || (shouldCompress(target) && info.size > 1024);
      const accepted = compressible ? acceptedEncodings(req.headers['accept-encoding']) : [];
      const encoding = packed ? accepted.find(name => name === 'gzip') : accepted[0];
      const decode = packed && !encoding;
      let size = info.size, dynamic = !packed && !!encoding;
      let stamp = `${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}`;
      if (packed) {
        stamp += decode ? '-packed-identity' : '-packed-gzip';
      } else if (encoding) {
        const sidecar = target + (encoding === 'br' ? '.br' : '.gz');
        try {
          const side = await stat(sidecar);
          if (side.isFile() && side.mtimeMs >= info.mtimeMs) {
            path = sidecar;
            size = side.size;
            stamp += `-${Math.floor(side.mtimeMs).toString(16)}-${side.size.toString(16)}`;
            dynamic = false;
          }
        } catch {}
        stamp += '-' + encoding;
      }
      const etag=`W/"${stamp}"`;
      // Repeat visits revalidate cheaply; the game's asset names are not
      // content-hashed, so nothing is cached as immutable.
      const cacheHeaders={'Cache-Control':isHtml?'no-cache':'public, max-age=3600','ETag':etag,'X-Content-Type-Options':'nosniff'};
      if(compressible)cacheHeaders['Vary']='Accept-Encoding';
      if(req.headers['if-none-match']===etag){res.writeHead(304,cacheHeaders);res.end();return;}
      const headers={...cacheHeaders,'Content-Type':mime};
      if(encoding)headers['Content-Encoding']=encoding;
      if (!dynamic && !decode) headers['Content-Length'] = size;
      if (req.method === 'HEAD') { res.writeHead(200, headers); res.end(); return; }
      if (dynamic) {
        const payload = await encodeOnce(`${target}:${info.mtimeMs}:${encoding}`, await readFile(target), encoding);
        res.writeHead(200, {...headers,'Content-Length':payload.length});
        res.end(payload);
      } else {
        res.writeHead(200, headers);
        if (decode) await pipeline(createReadStream(path), createGunzip(), res);
        else await pipeline(createReadStream(path), res);
      }
    }catch(error){if(res.headersSent||res.destroyed){res.destroy();return;}json(error.status|| (error.code==='ENOENT'?404:500),{error:error.status?error.message:error.code==='ENOENT'?'文件不存在':'服务器处理失败'});}
  });
  if(useSockets)attachRoomSockets(server,rooms);
  return server;
}
export function startNetworkServers({onListening}={}){
  const rooms=new NetworkRooms(),port=Number(process.env.PORT)||4173;
  for(const host of [...new Set([process.env.HOST||'127.0.0.1',process.env.LAN_HOST].filter(Boolean))]){
    const server=createNetworkServer({rooms});server.on('error',e=>console.error(`联机服务监听失败：${e.code}`));server.listen(port,host,()=>{
      console.log(`流星续剑录·江湖遗梦 2027（联机开发版）： http://${host.includes(':')?`[${host}]`:host}:${port}/`);
      if(['127.0.0.1','localhost','0.0.0.0','::'].includes(host)) console.log(`在浏览器打开：http://localhost:${port}/`);
      onListening?.({host,port});
    });
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))startNetworkServers();
