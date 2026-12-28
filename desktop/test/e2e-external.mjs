// node desktop/test/e2e-external.mjs (requires Chrome). All signaling stays local.
// Use real WebRTC, including the LAN path, with an in-memory MQTT relay.
import { chromium } from 'playwright-core';
import {createNetworkServer} from '../../network-server.mjs';
import assert from 'node:assert/strict';
const server=createNetworkServer(),peers=new Set(),errors=[];
let browser;
try{
  await new Promise((r,j)=>server.once('error',j).listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader']});
  const makePage=async()=>{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(18000);
    page.on('pageerror',e=>{console.log('error',e.stack);errors.push(e.message)});
    await page.route('**/*', r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    await page.addInitScript(()=>{
      const Peer=window.RTCPeerConnection;
      window.RTCPeerConnection=class extends Peer{constructor(config){super({...config,iceServers:[]})}};
    });
    await page.routeWebSocket('wss://**',ws=>{
      peers.add(ws);
      ws.onClose(()=>peers.delete(ws));
      ws.onMessage(data=>{
        if(data[0]===16)ws.send(Buffer.from([32,2,0,0]));
        if(data[0]===130)ws.send(Buffer.from([144,3,0,1,0]));
        if(data[0]===192)ws.send(Buffer.from([208,0]));
        if(data[0]===48){
          assert.ok(data.includes('dbtmp-room-v1/'));
          assert.ok(!data.includes('candidate:'));
          for(const other of peers)other.send(data);
        }
      });
    });
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('[data-open="network"]:visible').first().click();
    const click=text=>page.locator('#network-lobby').getByRole('button',{name:text,exact:true}).click();
    assert.equal(await page.locator('#network-lobby .network-tabs [aria-pressed=true]').innerText(),'自有线路');
    await click('局域网');
    await page.getByLabel('局域网邀请').waitFor();
    await click('外部线路');
    return {page,click};
  };
  const [a,b]=await Promise.all([makePage(),makePage()]);
  await a.click('HiveMQ 公共（欧洲）');
  assert.equal(peers.size,0,'selecting a provider should not contact it');
  await a.page.locator('[data-locale="en"]:visible').first().click();
  await a.page.getByRole('button',{name:'HiveMQ (Europe)',exact:true}).waitFor();
  await a.page.locator('[data-locale="zh-CN"]:visible').first().click();
  await a.page.getByRole('button',{name:'HiveMQ 公共（欧洲）',exact:true}).waitFor();
  await a.click('创建房间');
  const code=await a.page.getByLabel('外部邀请',{exact:true}).inputValue();
  assert.match(code,/^LX\d+-HiveMQ-/);
  console.log('Host created');
  await b.page.getByLabel('粘贴外部邀请').fill(code);
  await b.click('加入房间');
  await b.page.locator('.room-heading').waitFor();
  console.log('Guest joined',await b.page.locator('.room-heading').innerText());
  await a.page.locator('.room-seat:not(.empty)').nth(1).waitFor();
  await a.click('准备');await b.click('准备');
  await a.page.locator('.room-actions .start-primary:enabled').waitFor();
  assert.equal(peers.size,0,'pairing sockets should close before the match');
  await a.click('开始对战');
  for(const {page} of [a,b]){
    await page.waitForFunction(()=>document.querySelector('.network-match-board')?.innerText.length>0,null,{timeout:90000});
    const board=await page.locator('.network-match-board').innerText();
    assert.match(board,/WebRTC 直连/);console.log('In battle',board);
  }
  // Exercise the manual LAN handshake with real data channels as well.
  await a.page.evaluate(async()=>{
    const {DirectClient}=await import('./network-direct.js');
    let reply;
    const host=new DirectClient({}),guest=new DirectClient({onPair:()=>{reply=host.acceptReply(guest.reply);}});
    try{
      await host.connect('create',{name:'Test A'});
      await guest.connect('join',{name:'Test B',code:host.invitation});
      await reply;
      const {room}=await guest.command('ready',{ready:true});
      if(room.players.length!==2||!room.players[1].ready)throw Error('LAN handshake failed');
    }finally{host.shutdown();guest.shutdown();}
  });
  console.log('LAN handshake passed');
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  server.closeAllConnections();server.close();
}
