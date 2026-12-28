import {DirectClient,isDirectInvite} from './network-direct.js';
import {ExternalClient,EXTERNAL_LINES,parseExternalInvite} from './network-external.js';
import {MqttRoomClient,listMqttRooms} from './network-mqtt-bridge.js';
import {TRAINING_OPPONENTS} from './training-settings.js';
import {appearanceCharacterName,battleCharacterSelection} from './character-appearances.js';
import {NATIVE_WEAPON_MENU} from './native-weapon-menu.js';
import {NATIVE_WEAPON_APPEARANCES,nativeWeaponAppearanceName,normalizeNativeWeaponAppearances} from './native-weapon-appearances.js';
import {NETWORK_MAP_NAME,NETWORK_MODES,MAX_NETWORK_PLAYERS} from './network-rules.js';
import {NetworkClient} from './network-client.js';
const fighters=[...TRAINING_OPPONENTS.featured,...TRAINING_OPPONENTS.original];
const fighterName=f=>appearanceCharacterName(f.character,f.characterAppearance);
const limitNote='每间限 2 人。服务器出口带宽为 3 Mbps，多人同步容易造成延迟。局域网沿用相同的单挑规则。';
const lanNote='跨端直连支持网页、Mac 和 Windows。房主发出邀请，客人粘贴加入并把回执发回，房主确认即可。仅与同网且信任的玩家交换。';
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

  renderBrowser(node,button,focused){
    const draft=this.draft||={name:'江湖来客',mode:'leader',scoreLimit:10,timeLimit:600,code:'',invitation:'',externalInvite:'',line:'auto',method:'mqtt',mqttCode:''};
    const browserLan=this.lan&&!this.desktopLan;
    const showList=!browserLan&&(!this.external||this.publicRoom);
    const icon=(parent,id)=>{
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const use=document.createElementNS(svg.namespaceURI,'use');
      use.setAttribute('href','#i-'+id);svg.setAttribute('aria-hidden','true');
      svg.append(use);parent.prepend(svg);
    };
    const choice=(parent,title,selected,action)=>{
      const el=button(title,action,parent);
      el.setAttribute('aria-pressed',String(selected));
      el.name=title;
      return el;
    };
    const nav=node('div',undefined,'network-nav');
    const tabs=node('div',undefined,'room-filters network-tabs',nav);
    for(const [route,label] of [['own','自有线路'],['external','外部线路'],['lan','局域网']]){
      icon(choice(tabs,label,this.route===route,()=>this.switchNetwork(route)),route);
    }
    icon(node('span','双人对决 · '+NETWORK_MAP_NAME,'duel-map',nav),'duel');

    const layout=node('div',undefined,'room-browser');
    const main=node('section',undefined,'room-browser-main',layout);
    const aside=node('section',undefined,'room-create',layout);
    const tools=node('div',undefined,'room-tools',main);
    if(this.external){
      const methods=node('div',undefined,'room-filters external-methods',tools);
      for(const [value,title] of [['mqtt','公共房间（兼容 App）'],['direct','加密直连']]){
        choice(methods,title,value===draft.method,()=>{
          if(draft.method===value)return;
          this.resetList();draft.method=value;
          if(value==='direct'&&draft.line==='auto')draft.line=EXTERNAL_LINES[0].short;
          this.render();
        });
      }
      const nodes=node('div',undefined,'room-filters external-nodes',main);
      node('span','外部节点','',nodes);
      const choices=this.publicRoom?[{short:'auto',name:'自动选择'},...EXTERNAL_LINES]:EXTERNAL_LINES;
      for(const line of choices){
        choice(nodes,line.name,line.short===draft.line,()=>{
          if(draft.line===line.short)return;
          this.resetList();draft.line=line.short;this.render();
        });
      }
    }else node('h3',this.lan?'局域网房间':'联机房间','',tools);

    const scene=(title,hint,error=false)=>{
      const empty=node('div',undefined,'room-scene',main);
      empty.setAttribute('role',error?'alert':'status');
      node('strong',title,'',empty);
      if(hint)node('p',hint,'',empty);
    };
    if(showList){
      const refresh=button(this.listLoading?'正在读取…':'刷新列表',()=>this.refreshRooms(),tools,'room-refresh');
      refresh.disabled=!!this.listLoading;
      icon(refresh,'refresh');
      const rooms=this.availableRooms||[];
      const visible=rooms.filter(room=>!this.roomFilter||this.roomFilter==='all'||room.mode===this.roomFilter);
      const pending=this.publicRoom&&!this.directoryLine;
      const filters=node('div',undefined,'room-filters room-modes',main);
      for(const [value,label] of [['all','全部'],...Object.entries(NETWORK_MODES)]){
        choice(filters,label,(this.roomFilter||'all')===value,()=>{this.roomFilter=value;this.render();});
      }
      if(!pending&&!this.listLoading&&!this.listError){
        const provider=this.publicRoom&&draft.line==='auto'?this.directoryLine.short+' · ':'';
        node('span',provider+visible.length+' 个房间','room-count',filters).setAttribute('role','status');
      }
      if(this.listLoading)scene('正在读取…');
      else if(this.listError)scene('房间列表读取失败',this.listError,true);
      else if(pending)scene('查找公共房间','选择与对手相同的节点，点击「刷新列表」查找房间。');
      else if(!visible.length){
        if(rooms.length)scene('当前模式暂无房间','切换模式，或创建房间邀请对手。');
        else if(this.lan)scene('未发现房间','请在房主建房后刷新列表，或粘贴房主发来的邀请。');
        else scene('暂无房间','创建房间后，可将六位房间号发给对手。');
      }else{
        const list=node('div',undefined,'room-list',main);
        for(const room of visible){
          const row=node('div',undefined,'room-row',list);
          const host=node('div',undefined,'room-host',row);
          node('strong',room.hostName,'',host).translate=false;
          node('span',room.code,'',host);
          const info=node('div',undefined,'room-details',row);
          node('span',NETWORK_MODES[room.mode]||'盟主','',info);
          node('span',room.players+'/'+room.maxPlayers,'',info);
          node('span',room.phase==='waiting'?'等待加入':room.phase==='finished'?'已结束':'对战中','',info);
          const closed=room.phase!=='waiting',full=room.players>=room.maxPlayers;
          button(closed?'不可加入':full?'已满':'加入 '+room.code,
            ()=>this.connect('join',{name:draft.name,code:room.code},this.lan?room.address:undefined),row).disabled=closed||full;
        }
      }
    }else if(browserLan)scene('跨端直连',lanNote);
    else scene('外部邀请','房主选择节点并创建双人房间，将外部邀请私发给对手。加入时会自动匹配节点。');

    const input=(label,key,max,parent)=>{
      const field=node('input',undefined,'setting-select',parent);
      field.value=draft[key];field.name=key;field.maxLength=max;
      field.setAttribute('aria-label',label);field.placeholder=label;
      field.addEventListener('input',()=>draft[key]=field.value);
      return field;
    };
    const select=(label,key,options)=>{
      const box=node('label',label,'',aside),field=node('select',undefined,'setting-select',box);
      field.setAttribute('aria-label',label);field.name=key;
      for(const [value,text] of options)node('option',text,'',field).value=value;
      field.value=draft[key];
      field.addEventListener('change',()=>{
        draft[key]=field.value;
        if(key==='mode'||key==='transport')this.render();
      });
    };
    node('h3','召集同道','',aside);
    input('联机玩家名字','name',16,node('label','昵称','',aside));
    select('模式','mode',Object.entries(NETWORK_MODES));
    if(draft.mode==='leader')select('盟主击杀上限','scoreLimit',[[10,'10杀'],[5,'5杀'],[20,'20杀']]);
    select('时限','timeLimit',[[600,'10分钟'],[300,'5分钟'],[900,'15分钟']]);
    if(this.lan&&this.desktopLan){
      draft.transport??='native';
      select('建房方式','transport',[['native','桌面自动发现'],['direct','跨端直连（含网页）']]);
    }
    const direct=browserLan||this.lan&&draft.transport==='direct';
    if(this.lan&&!direct&&this.adapters?.length>1)select('房主地址','address',this.adapters.map(n=>[n.address,n.address+' · '+n.name]));
    const create=button('创建房间',()=>this.connect('create',{
      name:draft.name,mode:draft.mode,maxPlayers:MAX_NETWORK_PLAYERS,scoreLimit:Number(draft.scoreLimit),timeLimit:Number(draft.timeLimit)
    },direct?'direct':this.lan?draft.address:undefined),aside,'create-primary');
    create.disabled=this.lan&&!direct&&(!draft.address||!!this.listLoading);

    const byCode=!this.lan&&(!this.external||this.publicRoom);
    const joinBox=node('div',undefined,byCode?'room-code':'room-invite',byCode?aside:main);
    const key=byCode?(this.publicRoom?'mqttCode':'code'):(this.lan?'invitation':'externalInvite');
    const label=byCode?'房间号':this.lan?'局域网邀请':'粘贴外部邀请';
    const caption=node('label',byCode?'已有房间号？':label,'',joinBox);
    const field=input(label,key,byCode?6:this.lan?25000:96,joinBox);
    caption.htmlFor=field.id='join-'+key;
    if(byCode)field.placeholder='六位房间号';
    if(this.lan)field.placeholder=browserLan?'粘贴完整的跨端邀请':'粘贴跨端邀请或 IP/房间号';
    const join=button('加入房间',()=>this.lan?this.joinInvitation():this.connect('join',{
      name:draft.name,code:byCode?draft[key].trim().toUpperCase():draft[key]
    }),joinBox);
    field.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing)join.click();});

    const notes=node('div',undefined,'room-notes',main);
    if(this.external){
      if(this.publicRoom)node('p','与 App 使用同一节点，输入六位房间号或刷新列表加入。房主需保持游戏运行。','',notes);
      else node('p','无法直连时，可返回自有线路建房。','',notes);
      icon(node('p',this.publicRoom?'公共节点上的昵称、对战和聊天内容可被他人读取。开启语音可能公开 IP 地址。请勿发送隐私信息。':'公共节点只用于配对。对战使用 WebRTC 直连，双方可能看到彼此的 IP 地址。请只邀请信任的玩家。','room-privacy',notes),'shield');
    }else if(this.lan){
      if(this.desktopLan)node('p',lanNote,'',notes);
      node('p','房主退出后房间关闭。请允许游戏访问本地网络。','',notes);
    }else{
      node('p','请使用同一服务器的六位房间号。房主需保持游戏窗口运行。','',notes);
      node('p',limitNote,'',notes);
    }
    // A refresh or rule change replaces the form. Preserve the current keyboard position.
    if(focused?.name){
      const next=Array.from(this.root.querySelectorAll('[name]')).find(el=>el.name===focused.name);
      next?.focus({preventScroll:true});
      if(next?.tagName==='INPUT')next.setSelectionRange(focused.selectionStart,focused.selectionEnd);
    }
  }

  render(){
    const root=this.root;if(!root?.isConnected)return;
    const focused=root.contains(document.activeElement)?document.activeElement:null;
    root.replaceChildren();
    const node=(tag,text,cls,parent=root)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;};
    const button=(text,fn,parent=root,cls='')=>{
      const b=node('button',text,'secondary-button '+cls,parent);
      b.type='button';
      b.addEventListener('click',async()=>{
        try{
          const pending=fn();
          if(!pending)return;
          b.disabled=true;
          await pending;
        }catch(e){this.onNotice(e.message);}
        finally{if(b.isConnected)b.disabled=false;}
      });
      return b;
    };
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
    if(!this.client)return this.renderBrowser(node,button,focused);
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
      const weapon=Object.hasOwn(NATIVE_WEAPON_MENU,p.selection?.weapon)?p.selection.weapon:'sword';
      const weaponAppearances=normalizeNativeWeaponAppearances(p.selection?.weaponAppearances);
      const selection={...battleCharacterSelection(p.selection),weapon,weaponAppearances};
      const row=node('section',undefined,'room-seat',seats);
      if(room.mode==='deathmatch')row.dataset.team=p.team;
      const head=node('div',undefined,'duel-seat-head',row);
      node('strong',p.name+(p.id===room.hostId?' · 房主':'')+(mine?'（你）':''),'',head);
      node('span',(room.mode==='deathmatch'?(p.team===1?'红队 · ':'蓝队 · '):'')+(room.phase==='loading'?(p.loaded?'载入完成':'载入中'):p.ready?'已准备':'未准备'),p.ready?'duel-ready':'',head);
      const pick=(label,value,choices,change)=>{
        const box=node('label',label,'duel-pick',row);
        const field=node('select',undefined,'setting-select',box);
        field.setAttribute('aria-label',label);
        for(const [key,title] of choices)node('option',title,'',field).value=key;
        field.value=value;
        field.disabled=p.ready||!!this.changing||choices.length===1;
        field.onchange=async()=>{
          if(field.disabled||!field.isConnected||this.changing)return;
          this.changing=true;this.render();
          try{await this.client.command('loadout',{selection:{...selection,...change(field.value)}});}
          catch(e){this.onNotice(e.message);}
          finally{this.changing=false;this.render();}
        };
      };
      if(mine&&room.phase==='waiting'){
        const key=selection.characterAppearance==='original'?'original:'+selection.character:selection.characterAppearance;
        pick('出战角色',key,fighters.map(f=>[f.key,fighterName(f)]),v=>fighters.find(f=>f.key===v));
        pick('出战兵器',weapon,Object.entries(NATIVE_WEAPON_MENU).map(([id,w])=>[id,w.name]),weapon=>({weapon}));
        pick('兵器皮肤',weaponAppearances[weapon],NATIVE_WEAPON_APPEARANCES[weapon].map(skin=>[skin.id,skin.name]),
          id=>({weaponAppearances:{...weaponAppearances,[weapon]:id}}));
      }else{
        const show=(label,value,style='')=>{
          const line=node('div',undefined,'duel-pick duel-value',row);
          node('span',label,'',line);
          node('span',value,style,line);
        };
        show('出战角色',fighterName(selection),'duel-choice');
        show('出战兵器',NATIVE_WEAPON_MENU[weapon].name);
        show('兵器皮肤',nativeWeaponAppearanceName(weapon,weaponAppearances[weapon]),'duel-skin');
      }
    }
    if(room.players.length<2)node('div','等待对手加入','room-seat empty',seats);
    if(room.phase==='waiting')node('p','双方选好角色、兵器和皮肤并准备后，房主即可开局。开局前可取消准备调整，开局后兵器和皮肤锁定至本局结束。','room-status');
    if(room.phase==='loading')node('p','正在等待：'+room.players.filter(p=>!p.loaded).map(p=>p.name).join('、')+' 载入战场','room-wait').setAttribute('role','status');
    const actions=node('div',undefined,'room-actions');button('退出房间',()=>this.leave(),actions);
    if(room.phase==='waiting'){
      const self=room.players.find(p=>p.id===this.client.playerId);
      if(room.mode==='deathmatch')button(self.team===1?'切换到蓝队':'切换到红队',()=>this.client.command('team',{team:self.team===1?2:1}),actions);
      button(self.ready?'取消准备':'准备',()=>this.client.command('ready',{ready:!self.ready}),actions,this.client.host?'':'start-primary').disabled=!!this.changing;
      const waiting=room.players.filter(p=>!p.ready).map(p=>p.name);node('p',room.players.length<2?'至少两位玩家才能开局':waiting.length?'等待准备：'+waiting.join('、'):room.mode==='deathmatch'&&new Set(room.players.map(p=>p.team)).size<2?'请分到红蓝两队':'所有玩家已准备，等待房主开始','room-wait',actions);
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
      onFrame:(frame,history)=>{if(current()){if(this.session?.receive)this.session.receive(frame,history);else this.session?.apply(frame);}},onError:message=>stop('联机中断：'+message)});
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
