// Chinese is the source language of the existing templates. Keep original strings on the
// live nodes so a language change never replaces a form, a canvas, or its listeners.
const key = 'meteor-interface-language-v1';
const zh = 'zh-CN';
const cjk = /[\u3400-\u9fff]/u;
let locale = zh, lexicon, loading, request = 0, initialized = false;
const memo = new Map();
const originals = new WeakMap();
const attributes = ['title','alt','aria-label','aria-valuetext','placeholder'];
const ignored = 'script,style,noscript,textarea,svg,[translate=no],[contenteditable=true],.guestbook-message>p,.guestbook-comment>p,.guestbook-reply>p,.locale-switch button,.moon-seal,.brand-emblem,.player-seal,.opponent-seal,.hero-character-seal,.featured-seal,.character-seal,.sword-style-icon,.weapon-glyph,.resource-link>span:first-child,.load-emblem,.section-index';

function loadEnglish(){
  return loading ||= Promise.all([
    import('./locale-ui-en.js?v=paper-3-tiers1-jinhua-cure1-ferry1-wharf1-archives1-hudkeys1-letter4-ids1-xujian1-author1-groups1-spring-tale1-map-groups1-story-rage1-lite1-jinhua-end1-fps1-external1-app-room1-touch-layout1-lobby1-butterfly1-comet1-duelskins1-flowers1-credits1-petals2'), import('./locale-game-en.js?v=cloth-e19637650225-missions1'),
    import('./locale-shell-en.js?v=ink-2-xujian1')
  ]).then(([ui,game,shell])=>{
    const entries = new Map(Object.entries({...game.strings,...ui.strings,...shell.strings}));
    // Longest first. Do not split names or dialogue into arbitrary single characters.
    const terms = new Map();
    for(const word of [...entries.keys()].sort((a,b)=>b.length-a.length)){
      if(word.length<2 || !cjk.test(word[0])) continue;
      if(!terms.has(word[0])) terms.set(word[0],[]);
      terms.get(word[0]).push(word);
    }
    return {entries,terms,patterns:[shell.dynamic,ui.dynamic,game.dynamic]};
  }).catch(error=>{loading=null;throw error});
}

function translateLine(text){
  if(lexicon.entries.has(text))return lexicon.entries.get(text);
  if(!cjk.test(text))return text;
  for(const match of lexicon.patterns){
    const value=match(text,t);
    if(value!=null)return value;
  }
  if(/[·／｜\n]/u.test(text)){
    return text.split(/(\s*[·／｜\n]\s*)/u).map((part,i)=>i%2?part:t(part)).join('');
  }
  // Short combinations of catalogue entries, equipment stats and numeric counters.
  let result='';
  for(let i=0;i<text.length;){
    const term=lexicon.terms.get(text[i])?.find(word=>text.startsWith(word,i));
    if(!term){result+=text[i++];continue;}
    if(/[a-z0-9]$/i.test(result))result+=' ';
    result+=lexicon.entries.get(term);
    i+=term.length;
  }
  return result;
}

// Normalize labels only at the display boundary. Asset IDs and save data are untouched.
function chineseCopy(text){
  if(!/[a-z]/i.test(text))return text;
  return text.replace(/(冷燕|孟星魂|琉暮|琉星苓|琉汐|琉如烟|豆姐)-NEW/g,'$1-新')
    .replaceAll('YS-胡桃','胡桃').replaceAll('3D 查看当前人物和武器','三维查看人物和武器')
    .replace('结局 · Ending','结局').replace('片尾 · TheEnd','片尾')
    .replace('七夜听雪 · MENU','七夜听雪 · 大厅').replace(/ · music(\d+)$/,' · 曲目 $1');
}

export function t(source){
  if(typeof source!=='string')return source;
  if(locale===zh)return chineseCopy(source);
  const text=source.trim();
  if(!text)return source;
  if(!memo.has(text)){
    if(memo.size>2400)memo.clear();
    memo.set(text,translateLine(text));
  }
  const at=source.indexOf(text);
  return source.slice(0,at)+memo.get(text)+source.slice(at+text.length);
}

// Frequent HUD writes can skip both text node churn and observer work when stable.
export function uiText(element,value){
  const original=String(value??'');
  const rendered=t(original);
  if(element.textContent===rendered)return;
  element.textContent=rendered;
  if(element.firstChild && original!==rendered)originals.set(element.firstChild,{'':{original,rendered}});
}

function localize(node,attr=''){
  const current=attr?node.getAttribute(attr):node.data;
  if(!current?.trim())return;
  const saved=originals.get(node)?.[attr];
  const original=saved?.rendered===current?saved.original:current;
  const el=node.parentElement;
  if(!attr && el?.closest('.duel-seat-head>strong') && !/ · 房主|（你）/.test(original))return;
  const rendered=locale===zh
    ? (el?.closest('#network-lobby')&&!el.closest('option,.duel-value')?original:chineseCopy(original))
    : (!attr && el?.dataset.en || t(original));
  if(rendered===current)return;
  if(!originals.has(node))originals.set(node,Object.create(null));
  originals.get(node)[attr]={original,rendered};
  if(attr)node.setAttribute(attr,rendered);
  else node.data=rendered;
}

function visit(node){
  if(node.nodeType===3) {localize(node);return;}
  if(node.nodeType!==1||node.matches(ignored))return;
  for(const attr of attributes)if(node.hasAttribute(attr))localize(node,attr);
  for(const child of node.childNodes)visit(child);
}
function renderDocument(){
  document.documentElement.lang=locale;
  for(const control of document.querySelectorAll('[data-locale]')){
    control.setAttribute('aria-pressed',String(control.dataset.locale===locale));
    control.setAttribute('aria-label',locale===zh?(control.dataset.locale===zh?'中文':'英文'):(control.dataset.locale===zh?'Chinese':'English'));
  }
  visit(document.querySelector('title'));
  visit(document.body);
}
function preference(){
  try{return localStorage.getItem(key)==='en'?'en':zh;}catch{return zh;}
}
export function initLocale(){
  if(initialized)return;
  initialized=true;
  // In Chinese only normalize menu labels. Leave the frame loop alone.
  const observer=new MutationObserver(records=>{
    for(const record of records){
      const node=record.target;
      if(!node.isConnected)continue;
      if(record.type==='attributes'){
        if(!node.closest(ignored))localize(node,record.attributeName);
      }else if(record.type==='characterData'){
        if(!node.parentElement?.closest(ignored))localize(node);
      }else if(record.addedNodes.length && !node.closest(ignored)){
        for(const added of record.addedNodes)if(added.isConnected)visit(added);
      }
    }
  });
  async function select(language,save){
    const token=++request;
    if(language==='en'){
      try{lexicon=await loadEnglish();}
      catch(error){
        if(token===request){
          console.warn('English language pack unavailable',error);
          const notice=document.createElement('div');
          notice.className='locale-error';notice.setAttribute('role','alert');
          notice.textContent='英文语言包加载失败，请稍后重试。';
          (document.querySelector('dialog[open]')||document.body).append(notice);
          setTimeout(()=>notice.remove(),3500);
        }
        return;
      }
    }
    if(token!==request)return;
    observer.disconnect();
    locale=language;
    if(save)try{localStorage.setItem(key,language);}catch{}
    renderDocument();
    const options={subtree:true,childList:true,characterData:true,attributeFilter:attributes};
    if(locale==='en')observer.observe(document.body,options);
    else for(const scope of document.querySelectorAll('#lobby,#modal,.moon-workshop'))observer.observe(scope,options);
    observer.observe(document.querySelector('title'),options);
    window.dispatchEvent(new CustomEvent('meteor:locale',{detail:locale}));
  }
  document.addEventListener('click',event=>{
    const control=event.target.closest('[data-locale]');
    if(control)select(control.dataset.locale,true);
  });
  window.addEventListener('storage',event=>{if(event.key===key)select(preference(),false)});
  window.addEventListener('pageshow',event=>{if(event.persisted)select(preference(),false)});
  select(preference(),false);
}
if(typeof document!=='undefined' && document.body?.matches?.('.moon-workshop,.disclaimer-document'))initLocale();
