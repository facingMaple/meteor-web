// node desktop/test/e2e-external.mjs [--public-room] (requires Chrome).
// All signaling stays local, and Chrome supplies a synthetic microphone.
// Use real WebRTC, including the LAN path, with an in-memory MQTT relay.
import utils from 'playwright-core/lib/utilsBundle';
import { chromium } from 'playwright-core';
import {createNetworkServer} from '../../network-server.mjs';
import assert from 'node:assert/strict';
const server=createNetworkServer(),peers=new Set(),errors=[];
const publicRoom=process.argv.includes('--public-room');
let browser;
try{
  await new Promise((r,j)=>server.once('error',j).listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const relay=new utils.wsServer({server});
  relay.on('connection',ws=>{
    peers.add(ws);
    ws.on('close',()=>peers.delete(ws));
    ws.on('message',data=>{
      if(data[0]===16)ws.send(Buffer.from([32,2,0,0]));
      if(data[0]===130){
        let pos=1,count=0;
        while(data[pos++]&128){}
        pos+=2;
        while(pos<data.length){pos+=data.readUInt16BE(pos)+3;count++;}
        ws.send(Buffer.from([144,2+count,0,1,...Array(count).fill(0)]));
      }
      if(data[0]===192)ws.send(Buffer.from([208,0]));
      if(data[0]===48){
        assert.ok(data.includes('dbtmp-room-v1/'));
        if(!publicRoom)assert.ok(!data.includes('candidate:'));
        for(const other of peers)other.send(data);
      }
    });
  });
  const makePage=async()=>{
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(18000);
    page.on('pageerror',e=>{console.log('error',e.stack);errors.push(e.message)});
    await page.route('**/*', r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    await page.addInitScript(()=>{
      const Peer=window.RTCPeerConnection;
      window.WebSocket=class extends WebSocket{
        constructor(url,protocol){super('ws://'+location.host+'/mqtt',protocol);}
      };
      window.RTCPeerConnection=class extends Peer{constructor(config){super({...config,iceServers:[]})}};
    });
    await page.goto(base+'/',{waitUntil:'domcontentloaded'});
    await page.locator('[data-open="network"]:visible').first().click();
    const click=text=>page.locator('#network-lobby').getByRole('button',{name:text,exact:true}).click();
    assert.equal(await page.locator('#network-lobby .network-tabs [aria-pressed=true]').innerText(),'自有线路');
    await click('局域网');
    await page.getByLabel('局域网邀请').waitFor();
    await click('外部线路');
    if(!publicRoom)await click('加密直连');
    return {page,click};
  };
  const [a,b]=await Promise.all([makePage(),makePage()]);
  await a.click('HiveMQ 公共（欧洲）');
  assert.equal(peers.size,0,'selecting a provider should not contact it');
  await a.page.locator('[data-locale="en"]:visible').first().click();
  await a.page.getByRole('button',{name:'HiveMQ (Europe)',exact:true}).waitFor();
  await a.page.locator('[data-locale="zh-CN"]:visible').first().click();
  await a.page.getByRole('button',{name:'HiveMQ 公共（欧洲）',exact:true}).waitFor();
  if(publicRoom){
    await b.click('HiveMQ 公共（欧洲）');
    await a.page.getByLabel('联机玩家名字').fill('侠客甲');
    await b.page.getByLabel('联机玩家名字').fill('侠客乙');
    if(process.env.LX_TEST_SHOTS)await a.page.screenshot({path:'work/mqtt-lobby.png'});
    await a.click('创建房间');
    await a.page.locator('#network-lobby :is(.room-heading,[role=alert])').first().waitFor({timeout:11000});
    const room=await a.page.locator('#network-lobby').innerText();
    assert.ok(room.includes('复制房间号'),room);
    const code=room.match(/[A-F0-9]{6}/)[0];
    console.log('Created MQTT room');
    await b.click('刷新列表');
    await b.click('加入 '+code);
  }else{
    await a.click('创建房间');
    const code=await a.page.getByLabel('外部邀请',{exact:true}).inputValue();
    assert.match(code,/^LX\d+-HiveMQ-/);
    await b.page.getByLabel('粘贴外部邀请').fill(code);
    await b.click('加入房间');
  }
  await b.page.locator('.room-heading').waitFor();
  console.log('Guest joined',await b.page.locator('.room-heading').innerText());
  await a.page.locator('.room-seat:not(.empty)').nth(1).waitFor();
  if(publicRoom){
    for(const {page} of [a,b])await page.getByText('语音已关闭',{exact:true}).waitFor();
    const msg=b.page.locator('.lx-voice input');
    await msg.fill('准备好了吗？');await msg.press('Enter');
    await a.page.getByText('侠客乙：准备好了吗？',{exact:true}).waitFor();
    await a.page.locator('.lx-voice input').fill('准备好了。');await a.click('发送');
    await b.page.getByText('侠客甲：准备好了。',{exact:true}).waitFor();
    await a.click('开启语音');await b.click('开启语音');
    for(const {page} of [a,b])await page.getByText('通话中',{exact:true}).waitFor();
    await a.click('静音');
    await a.page.getByText('麦克风已静音',{exact:true}).waitFor();
    if(process.env.LX_TEST_SHOTS)await a.page.screenshot({path:'work/mqtt-room.png'});
    await a.click('取消静音');
    await a.click('关闭语音');await b.click('关闭语音');
    console.log('Chat, voice and mute passed');
  }
  await a.click('准备');await b.click('准备');
  await a.page.locator('.room-actions .start-primary:enabled').waitFor();
  assert.equal(peers.size,publicRoom?2:0,'only public rooms stay connected to MQTT');
  await a.click('开始对战');
  for(const {page} of [a,b]){
    await page.waitForFunction(()=>document.querySelector('.network-match-board')?.innerText.length>0,null,{timeout:90000});
    const board=await page.locator('.network-match-board').innerText();
    assert.match(board,publicRoom?/MQTT/:/WebRTC 直连/);console.log('In battle',board);
  }
  if(publicRoom){
    await a.page.keyboard.press('Escape');
    const box=a.page.locator('#modal .lx-voice input');
    await box.fill('中场休息');
    await box.press('Enter');
    await a.page.locator('#modal .lx-voice-log').getByText('侠客甲：中场休息',{exact:true}).waitFor();
    await a.page.locator('#modal [data-do="lobby"]').click();
    for(const {page} of [a,b])await page.locator('.network-match-board').waitFor({state:'detached'});
    console.log('Pause chat and both exits passed');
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
