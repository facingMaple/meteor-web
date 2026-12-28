import {DirectClient,isDirectInvite} from './network-direct.js';
import {ExternalClient,EXTERNAL_LINES,parseExternalInvite} from './network-external.js';
import {MqttRoomClient,listMqttRooms} from './network-mqtt-bridge.js';
import {TRAINING_OPPONENTS} from './training-settings.js';
import {appearanceCharacterName,battleCharacterSelection} from './character-appearances.js';
import {NATIVE_WEAPON_MENU} from './native-weapon-menu.js';
import {NETWORK_MAP_NAME,NETWORK_MODES,MAX_NETWORK_PLAYERS} from './network-rules.js';
import {NetworkClient} from './network-client.js';
const fighters=[...TRAINING_OPPONENTS.featured,...TRAINING_OPPONENTS.original];
const fighterName=f=>appearanceCharacterName(f.character,f.characterAppearance);
const limitNote='每间限 2 人。服务器出口带宽为 3 Mbps，多人同步容易造成延迟。局域网沿用相同的单挑规则。';
export class NetworkLobby{
  constructor({getGame,getSelection=()=>undefined,onStart,onStop,onNotice,onResult=()=>{},createClient=options=>new NetworkClient(options),createSession=async (...args)=>(await import('./network-game.js')).NetworkGame.create(...args)}){Object.assign(this,{getGame,getSelection,onStart,onStop,onNotice,onResult,createClient,createSession});}
  route='own';
  get lan(){return this.route==='lan';}
  get external(){return this.route==='external';}
  get publicRoom(){return this.external&&this.draft?.method==='mqtt';}
  resetList(){
    this.scan?.abort();this.scan=null;this.directoryLine=null;
    this.search=(this.search||0)+1;
    this.listLoading=false;this.availableRooms=[];this.listError=this.error='';this.roomFilter='all';
  }
  mount(root){this.desktopLan=!!globalThis.meteorDesktop?.info?.lan;this.root=root;this.render();if(!this.client&&!this.external)this.refreshRooms();}
  async refreshRooms(){
    if(this.listLoading||this.client||this.external&&!this.publicRoom)return;
    const search=this.search=(this.search||0)+1;
    this.listLoading=true;this.listError='';this.render();
    try{
      if(this.lan&&!this.desktopLan)return;
      if(this.publicRoom){
        this.scan=new AbortController();
        this.availableRooms=[];this.directoryLine=null;
        const result=await listMqttRooms(this.draft.line,this.scan.signal);
        if(search===this.search){this.availableRooms=result.rooms;this.directoryLine=result.line;}
        return;
      }
      const result=await new NetworkClient().api(this.lan?'/api/lan/discover':'/api/rooms/list');
      if(search!==this.search)return;
      this.availableRooms=result.rooms;
      if(this.lan){
        this.adapters=result.adapters;
        if(!this.adapters.some(n=>n.address===this.draft.address))this.draft.address=this.adapters[0]?.address;
        if(!this.adapters.length)this.listError='未找到局域网地址，请连接 Wi-Fi 或有线网络后刷新。';
      }
    }catch(error){if(search===this.search)this.listError=error.message;}
    finally{if(search===this.search){this.listLoading=false;if(!this.client)this.render();}}
  }
  switchNetwork(route){
    if(this.route===route||this.client)return;
    this.route=route;this.resetList();
    if(this.external)this.render();
    else return this.refreshRooms();
  }
  joinInvitation(){
    const {name,invitation}=this.draft;
    if(isDirectInvite(invitation))return this.connect('join',{name,code:invitation.trim()},'direct');
    if(!this.desktopLan)throw Error('请粘贴跨端邀请。桌面版房主需选择「跨端直连」建房。');
    const value=invitation.trim().toUpperCase();
    const match=value.match(/^(\d{1,3}(?:\.\d{1,3}){3})\s*\/\s*([A-F0-9]{6})$/);
    if(match)return this.connect('join',{name,code:match[2]},match[1]);
    const known=this.availableRooms?.filter(r=>r.code===value);
    if(known?.length===1)return this.connect('join',{name,code:value},known[0].address);
    throw Error('请粘贴房主复制的完整邀请，例如 192.168.1.10/ABC123');
  }

  render(){
    const root=this.root;if(!root?.isConnected)return;root.replaceChildren();
    const node=(tag,text,cls,parent=root)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;};
    const button=(text,fn,parent=root,cls='')=>{const b=node('button',text,'secondary-button '+cls,parent);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await fn();}catch(e){this.onNotice(e.message);}finally{if(b.isConnected)b.disabled=false;}});return b;};
    const copyBox=(label,text,parent)=>{
      const field=node('input',undefined,'setting-select',parent);
      field.value=text;field.readOnly=true;field.setAttribute('aria-label',label);field.addEventListener('focus',()=>field.select());
      button('复制'+label,async()=>{
        try{await navigator.clipboard.writeText(text);this.onNotice(label+'已复制');}
        catch{field.focus();field.select();this.onNotice('已选中，请手动复制');}
      },parent);
    };
    if(this.error)node('p',this.error).setAttribute('role','alert');
    if(this.connecting&&!this.client?.room){
      if(this.client?.reply){
        node('h3','将回执发给房主');
        node('p','房主粘贴回执并确认后，双方自动进入备战。请在两分钟内完成。');
        copyBox('回执',this.client.reply,node('div',undefined,'lan-join'));
      }else node('p','正在连接房间…','room-status').setAttribute('role','status');
      button('取消连接',()=>this.leave());return;
    }
    if(!this.client){
      const draft=this.draft||={name:'江湖来客',mode:'leader',scoreLimit:10,timeLimit:600,code:'',invitation:'',externalInvite:'',line:'auto',method:'mqtt',mqttCode:''};
      const tabs=node('div',undefined,'room-filters network-tabs');
      for(const [route,label] of [['own','自有线路'],['external','外部线路'],['lan','局域网']]){
        button(label,()=>this.switchNetwork(route),tabs).setAttribute('aria-pressed',String(this.route===route));
      }
      const browserLan=this.lan&&!this.desktopLan,showList=!browserLan&&(!this.external||this.publicRoom);
      const layout=node('div',undefined,'room-browser'),main=node('section',undefined,'room-browser-main',layout),aside=node('section',undefined,'room-create',layout);
      const tools=node('div',undefined,'room-tools',main);node('h3',this.external?'外部节点':this.lan?'局域网房间':'联机房间','',tools);if(showList)button(this.listLoading?'正在读取…':'刷新列表',()=>this.refreshRooms(),tools).disabled=!!this.listLoading;
      if(this.external){
        const methods=node('div',undefined,'room-filters external-methods',main);
        for(const [value,title] of [['mqtt','公共房间（兼容 App）'],['direct','加密直连']]){
          button(title,()=>{
            if(draft.method===value)return;
            this.resetList();draft.method=value;
            if(value==='direct'&&draft.line==='auto')draft.line=EXTERNAL_LINES[0].short;
            this.render();
          },methods).setAttribute('aria-pressed',String(value===draft.method));
        }
        const nodes=node('div',undefined,'room-filters external-nodes',main);
        const choices=this.publicRoom?[{short:'auto',name:'自动选择'},...EXTERNAL_LINES]:EXTERNAL_LINES;
        for(const line of choices){
          button(line.name,()=>{
            if(draft.line===line.short)return;
            this.resetList();draft.line=line.short;this.render();
          },nodes).setAttribute('aria-pressed',String(line.short===draft.line));
        }
        if(this.publicRoom){
          node('p','与 App 使用同一节点，输入六位房间号或刷新列表加入。房主需保持游戏运行。','duel-limit',main);
          node('p','公共节点上的昵称、对战和聊天内容可被他人读取。开启语音可能公开 IP 地址。请勿发送隐私信息。','',main);
          if(this.directoryLine)node('strong',this.directoryLine.name,'room-status',main);
        }else{
          node('p','房主选择节点并创建双人房间，将外部邀请私发给对手。加入时会自动匹配节点。','duel-limit',main);
          node('p','公共节点只用于配对。对战使用 WebRTC 直连，双方可能看到彼此的 IP 地址。请只邀请信任的玩家。','',main);
        }
      }else node('p',limitNote,'duel-limit',main);
      if(this.lan)node('p','跨端直连支持网页、Mac 和 Windows。房主发出邀请，客人粘贴加入并把回执发回，房主确认即可。仅与同网且信任的玩家交换。','',main);
      if(showList){
      const filters=node('div',undefined,'room-filters',main);for(const [value,label] of [['all','全部'],...Object.entries(NETWORK_MODES)]){const choice=button(label,()=>{this.roomFilter=value;this.render();},filters);choice.setAttribute('aria-pressed',String((this.roomFilter||'all')===value));}
      if(this.listError)node('p',this.listError,'',main).setAttribute('role','alert');
      else if(!this.listLoading&&(!this.publicRoom||this.directoryLine)&&!(this.availableRooms||[]).length)node('p',this.lan?'未发现房间。请在房主建房后刷新列表，或粘贴房主发来的邀请。':'还没有房间。创建房间后，可将六位房间号发给对手。','',main);
      const visibleRooms=(this.availableRooms||[]).filter(room=>!this.roomFilter||this.roomFilter==='all'||room.mode===this.roomFilter);if(!this.listLoading&&(this.availableRooms||[]).length&&!visibleRooms.length)node('p','当前模式没有房间，可切换模式或创建房间。','',main);
      for(const room of visibleRooms){const row=node('div',undefined,'room-row',main);node('p',`${room.hostName}的房间\n${room.code} · ${NETWORK_MODES[room.mode]||'盟主'} · ${room.players}/${room.maxPlayers}人 · ${room.phase==='waiting'?'等待加入':room.phase==='finished'?'已结束':'对战中'}`,'',row);button(room.phase!=='waiting'?'不可加入':room.players>=room.maxPlayers?'已满':'加入 '+room.code,()=>this.connect('join',{name:draft.name,code:room.code},this.lan?room.address:undefined),row).disabled=room.phase!=='waiting'||room.players>=room.maxPlayers;}
      }
      node('h3','召集同道','',aside);
      const input=(label,key,max,parent=aside)=>{const field=node('input',undefined,'setting-select',parent);field.value=draft[key];field.maxLength=max;field.setAttribute('aria-label',label);field.placeholder=label;field.addEventListener('input',()=>draft[key]=field.value);return field;};
      input('联机玩家名字','name',16);
      const select=(label,key,options)=>{const box=node('label',label,'',aside),field=node('select',undefined,'setting-select',box);field.setAttribute('aria-label',label);for(const [value,text] of options){const option=node('option',text,'',field);option.value=value;}field.value=draft[key];field.addEventListener('change',()=>{draft[key]=field.value;if(key==='mode')this.render();});return field;};
      select('模式','mode',Object.entries(NETWORK_MODES));
      if(draft.mode==='leader')select('盟主击杀上限','scoreLimit',[[10,'10杀'],[5,'5杀'],[20,'20杀']]);
      select('时限','timeLimit',[[600,'10分钟'],[300,'5分钟'],[900,'15分钟']]);
      if(this.lan&&this.desktopLan){
        draft.transport??='native';
        select('建房方式','transport',[['native','桌面自动发现'],['direct','跨端直连（含网页）']]).addEventListener('change',()=>this.render());
      }
      const direct=browserLan||this.lan&&draft.transport==='direct';
      if(this.lan&&!direct&&this.adapters?.length>1)select('房主地址','address',this.adapters.map(n=>[n.address,n.address+' · '+n.name]));
      const create=button('创建房间',()=>this.connect('create',{name:draft.name,mode:draft.mode,maxPlayers:MAX_NETWORK_PLAYERS,scoreLimit:Number(draft.scoreLimit),timeLimit:Number(draft.timeLimit)},direct?'direct':this.lan?draft.address:undefined),aside,'create-primary');
      if(this.publicRoom){
        node('p','已有房间号？','',aside);
        const field=input('房间号','mqttCode',6);
        const join=button('加入房间',()=>this.connect('join',{name:draft.name,code:draft.mqttCode.trim().toUpperCase()}),aside);
        field.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing)join.click();});
        return;
      }
      if(this.external){
        const invite=node('div',undefined,'lan-join',main);
        const field=input('粘贴外部邀请','externalInvite',96,invite);
        const join=button('加入房间',()=>this.connect('join',{name:draft.name,code:draft.externalInvite}),invite);
        field.addEventListener('keydown',event=>{if(event.key==='Enter')join.click();});
        node('p','无法直连时，可返回自有线路建房。','',aside);
        return;
      }
      if(this.lan){
        create.disabled=!direct&&(!draft.address||!!this.listLoading);
        const invite=node('div',undefined,'lan-join',main);
        const field=input('局域网邀请','invitation',25000,invite);
        field.placeholder=browserLan?'粘贴完整的跨端邀请':'粘贴跨端邀请或 IP/房间号';
        const join=button('加入房间',()=>this.joinInvitation(),invite);
        field.addEventListener('keydown',event=>{if(event.key==='Enter')join.click();});
        node('p','房主退出后房间关闭。请允许游戏访问本地网络。','',aside);
        return;
      }
      node('p','已有房间号？','',aside);input('房间号','code',6);button('加入房间',()=>this.connect('join',{name:draft.name,code:draft.code.trim().toUpperCase()}),aside);
      node('p','请使用同一服务器的六位房间号。房主需保持游戏窗口运行。','',aside);return;
    }
    const room=this.client.room,heading=node('div',undefined,'room-heading');node('h3',`房间 ${room.code} · ${NETWORK_MODES[room.mode]||'盟主'} · ${room.players.length}/${room.maxPlayers||MAX_NETWORK_PLAYERS}人`,'',heading);
    if(this.client instanceof ExternalClient){
      node('span',this.client.line.name,'room-status',heading);
      if(this.client.host&&room.players.length===1){
        copyBox('外部邀请',this.client.invitation,node('div',undefined,'lan-join'));
        node('p','请将完整邀请私发给对手，六位房间号无法单独加入。','room-status');
      }
    }else if(this.client.lanAddress){
      const invitation=this.client.lanAddress+'/'+room.code;
      button('复制邀请',async()=>{
        try{await navigator.clipboard.writeText(invitation);this.onNotice('局域网邀请已复制');}
        catch{this.onNotice('请手动复制局域网邀请 '+invitation);}
      },heading);
      node('p','局域网邀请  '+invitation+'  ·  房主退出后房间关闭','room-status lan-invitation');
    }else if(this.client instanceof DirectClient){
      if(this.client.host&&room.players.length===1){
        node('p','跨端直连 · 请将完整邀请发给同网玩家，再粘贴对方的回执。','room-status');
        if(this.client.invitation){
          const invite=node('div',undefined,'lan-join');
          copyBox('跨端邀请',this.client.invitation,invite);
          const field=node('input',undefined,'setting-select',invite);
          field.placeholder='粘贴对方回执';field.setAttribute('aria-label','粘贴回执');field.maxLength=25000;
          button('确认直连',async()=>{await this.client.acceptReply(field.value);this.onNotice('正在建立直连…');},invite);
        }else node('p','正在生成跨端邀请…');
      }else node('p','局域网 · 跨端直连','room-status');
    }else button('复制房间号',async()=>{
      try{await navigator.clipboard.writeText(room.code);this.onNotice('房间号已复制');}
      catch{this.onNotice('房间号 '+room.code);}
    },heading);
    if(this.client instanceof MqttRoomClient){
      node('span',this.client.line.name,'room-status',heading);
      this.client.voice.mount(root);
    }
    const rule=room.mode==='deathmatch'?'死斗 · 阵亡后本局不复活':room.scoreLimit+' 杀获胜';
    node('p',NETWORK_MAP_NAME+'  ·  '+rule+'  ·  '+room.timeLimit/60+' 分钟','room-status');
    const seats=node('div',undefined,'room-seats duel-seats');
    for(const p of room.players){
      const mine=p.id===this.client.playerId;
      const selection={...p.selection,...battleCharacterSelection(p.selection)};
      const row=node('section',undefined,'room-seat',seats);
      if(room.mode==='deathmatch')row.dataset.team=p.team;
      node('strong',p.name+(p.id===room.hostId?' · 房主':'')+(mine?'（你）':''),'',row);
      node('span',(room.mode==='deathmatch'?(p.team===1?'红队 · ':'蓝队 · '):'')+(room.phase==='loading'?(p.loaded?'载入完成':'载入中'):p.ready?'已准备':'未准备'),p.ready?'duel-ready':'',row);
      const pick=(label,value,choices,change)=>{
        const box=node('label',label,'duel-pick',row);
        const field=node('select',undefined,'setting-select',box);
        field.setAttribute('aria-label',label);
        for(const [key,title] of choices)node('option',title,'',field).value=key;
        field.value=value;
        field.disabled=p.ready||!!this.changing;
        field.onchange=async()=>{
          if(this.changing)return;
          this.changing=true;this.render();
          try{await this.client.command('loadout',{selection:{...selection,...change(field.value)}});}
          catch(e){this.onNotice(e.message);}
          finally{this.changing=false;this.render();}
        };
      };
      if(mine&&room.phase==='waiting'){
        const key=selection.characterAppearance==='original'?'original:'+selection.character:selection.characterAppearance;
        pick('出战角色',key,fighters.map(f=>[f.key,fighterName(f)]),v=>fighters.find(f=>f.key===v));
        pick('出战兵器',p.selection.weapon,Object.entries(NATIVE_WEAPON_MENU).map(([id,w])=>[id,w.name]),weapon=>({weapon}));
      }else{
        node('span',fighterName(selection),'duel-choice',row);
        node('span',NATIVE_WEAPON_MENU[p.selection.weapon]?.name||'长剑','',row);
      }
    }
    if(room.players.length<2)node('div','等待对手加入','room-seat empty',seats);
    node('p','双方选好角色和兵器并准备后，房主即可开局。取消准备可重新选择。','room-status');
    if(room.phase==='loading')node('p','正在等待：'+room.players.filter(p=>!p.loaded).map(p=>p.name).join('、')+' 载入战场','room-wait').setAttribute('role','status');
    const actions=node('div',undefined,'room-actions');button('退出房间',()=>this.leave(),actions);
    if(room.phase==='waiting'){
      const self=room.players.find(p=>p.id===this.client.playerId);
      if(room.mode==='deathmatch')button(self.team===1?'切换到蓝队':'切换到红队',()=>this.client.command('team',{team:self.team===1?2:1}),actions);
      button(self.ready?'取消准备':'准备',()=>this.client.command('ready',{ready:!self.ready}),actions,this.client.host?'':'start-primary').disabled=!!this.changing;
      const waiting=room.players.filter(p=>!p.ready).map(p=>p.name);node('p',room.players.length<2?'至少两位玩家才能开局':waiting.length?'等待准备：'+waiting.join('、'):room.mode==='deathmatch'&&new Set(room.players.map(p=>p.team)).size<2?'请分到红蓝两队':'所有玩家已准备，等待房主开始','room-wait');
      if(this.client.host)button('开始对战',()=>this.client.command('start'),actions,'start-primary').disabled=room.players.length<2||!room.players.every(p=>p.ready)||room.mode==='deathmatch'&&new Set(room.players.map(p=>p.team)).size<2;
    }
    if(room.phase==='finished'){
      const ids=room.result?.winnerIds||[];node('h3',ids.length?(room.mode==='deathmatch'?(room.result.winnerTeam===1?'红队获胜':'蓝队获胜'):(ids.length>1?'并列第一：':'获胜：')+room.players.filter(p=>ids.includes(p.id)).map(p=>p.name).join('、')):'平局');
      for(const score of [...(room.scores||[])].sort((a,b)=>b.kills-a.kills))node('p',`${room.players.find(p=>p.id===score.id)?.name||'已离场玩家'} · ${score.kills}击杀 / ${score.deaths}死亡`);
      if(this.client.host)button('再来一局',()=>this.client.command('rematch'),actions,'start-primary');else node('p','等待房主开启下一局','room-wait');
    }
  }
  async connect(kind,data,lanAddress){
    if(this.lan&&!lanAddress)throw Error('请刷新局域网房间列表');
    if(this.external&&!this.publicRoom&&kind==='join')this.draft.line=parseExternalInvite(data.code).line.short;
    if((!this.external||this.publicRoom)&&kind==='join'&&lanAddress!=='direct'&&!/^[A-F0-9]{6}$/.test(data.code))throw Error('请输入六位房间号');
    if(this.connecting||this.client)return;this.error='';this.connecting=true;const generation=this.generation=(this.generation||0)+1;
    const current=()=>this.client===client&&this.generation===generation;
    const stop=message=>{if(current()){this.leave(false);this.onStop(message);}};
    let factory=this.createClient;
    if(this.publicRoom){
      const line=this.directoryLine?.short||this.draft.line;
      this.resetList();
      factory=options=>new MqttRoomClient({...options,line});
    }else if(this.external)factory=options=>new ExternalClient({...options,line:this.draft.line});
    else if(lanAddress==='direct')factory=options=>new DirectClient(options);
    const client=factory({lanAddress:lanAddress==='direct'?undefined:lanAddress,onPair:()=>this.render(),getAngle:()=>this.getGame()?.cameraAngle||0,getPitch:()=>this.getGame()?.localControl?.aimPitch||0,getFrame:()=>current()?this.session?.snapshot():null,
      onRoom:r=>{if(current())this.roomChanged(r,client).catch(error=>stop('联机状态错误：'+error.message));},
      onInput:inputs=>{if(!current())return;if(!this.session?.active)throw Error('战斗未就绪，无法应用操作');this.session.inputs(inputs);},
      onFrame:frame=>{if(current()){if(this.session?.receive)this.session.receive(frame);else this.session?.apply(frame);}},onError:message=>stop('联机中断：'+message)});
    try{this.client=client;this.render();await client.connect(kind,{...data,selection:this.getSelection()});if(current())this.render();}
    catch(e){if(current()){client.closed=true;clearInterval(client.timer);this.client=null;this.error=e.message;throw e;}}
    finally{if(this.generation===generation){this.connecting=false;this.render();}}

  }
  async roomChanged(room,client=this.client){
    if(!client||client!==this.client||client.closed)return;
    this.session?.reconcile?.(room);
    const signature=JSON.stringify(room);if(signature!==this.signature){this.signature=signature;this.render();}
    if(room.phase==='loading'&&!this.session&&!this.loading){
      const task=this.loading={},generation=this.generation;let game;
      const current=()=>generation===this.generation&&this.client===client&&!client.closed;
      const valid=()=>current()&&client.room.round===room.round&&client.room.phase==='loading'&&(!game||this.getGame()===game);
      try{
        await this.onStart(valid,room.players?.find(player=>player.id===client.playerId)?.selection);if(!valid()){if(current()&&client.room.phase==='waiting')this.onStop('房间已结束');return;}
        game=this.getGame();const session=await this.createSession(game,client,room,{isCurrent:valid});
        if(!valid()){session?.dispose();if(current()&&client.room.phase==='waiting')this.onStop('房间已结束');return;}
        if(!session)return;this.session=session;await client.command('loaded');
      }
      catch(e){if(current()){this.leave(false);this.onStop('战场载入失败：'+e.message);}}
      finally{if(this.loading===task)this.loading=null;}
    }
    if(room.phase==='playing'&&this.session&&!this.session.active){this.session.play();this.onNotice(`${NETWORK_MODES[room.mode]||'盟主'}开始`);}
    if(room.phase==='finished'&&this.session){this.session.finish?.(room.result);if(this.resultRound!==room.round){this.resultRound=room.round;this.onResult(room);}}
    if(room.phase==='waiting'&&this.session){this.session.dispose();this.session=null;this.onNotice('已回到房间，请准备下一局');this.render();}
  }
  async leave(notify=true){this.generation=(this.generation||0)+1;this.connecting=false;this.error='';this.resultRound=null;const client=this.client;this.client=null;this.session?.dispose();this.session=null;this.signature='';this.render();if(notify)this.onStop('已退出联机房间');try{await client?.leave();}catch{}}
}
