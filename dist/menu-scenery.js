import { SULFUR_MAP } from './sulfur-map.js';
import { SNOW_CITY_MAP } from './snow-city-map.js';
import { MINGSHA_MAP } from './mingsha-map.js';
import { QIYUN_MAP } from './qiyun-map.js';
import { ZHAOXUAN_MAP } from './zhaoxuan-map.js';

// 首页轮播、整装卡片、全部战场共用这个顺序。
export const GORGE_MAP = Object.freeze({
  id:'sn03',name:'一线天',image:'./assets/menu/maps/sn03.webp?v=gorge-2',
  english:'THE NARROW PASS',poem:'云开千嶂，一线晨光。',detail:'云栈飞瀑 · 晨雾雄关',available:true
});
export const FEATURED_MAPS = [
  {id:'sn06bg',name:'云海晨光 · 玄玉八卦台',image:'./assets/menu/maps/sn06bg.webp?v=peak-v1'},
  SNOW_CITY_MAP,
  MINGSHA_MAP,
  SULFUR_MAP,
  {id:'sn01',name:'钟乳洞',image:'./assets/menu/maps/sn01.webp?v=karst-1'},
  GORGE_MAP,
  {...QIYUN_MAP,image:'./assets/enhanced/maps/qiyun/preview.webp'},
  {...ZHAOXUAN_MAP,image:'./assets/enhanced/maps/zhaoxuan/preview.webp'},
  {id:'suchou-sn15',name:'失落山谷',image:'./assets/menu/maps/suchou-sn15.webp'},
];
export const SCENERY_MAPS = [
  ...FEATURED_MAPS,
  {id:'sn06',name:'四方阵',image:'./assets/menu/maps/sn06.webp'},
  {id:'sn10',name:'炼铁狱',image:'./assets/menu/maps/sn10.webp'},
];
export const sceneryMapId=id=>({sifang:'sn06',cave:'sn01',forge:'sn10'}[id]||id);
// Retail maps run sn01-sn21; sn3x is the community-map range (紫禁城 is sn38).
export const sceneryImage=id=>{const key=sceneryMapId(id);return SCENERY_MAPS.find(map=>map.id===key)?.image||(/^sn(0[1-9]|1[0-9]|2[01]|3\d)$/.test(key)?`./assets/menu/maps/${key}.webp`:null);};
// Only changes presentation; never loads a 3D scene or changes the chosen match map.
export class SceneryCarousel {
  constructor({show,active,delay=9000,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}){Object.assign(this,{show,active,delay,schedule,cancel});this.id='qiyun';this.timer=null;this.paused=false;this.enabled=false;}
  display(id){this.id=sceneryMapId(id);this.show(this.id);}
  start(id=this.id){this.stop();this.enabled=true;this.display(id);this.arm();}
  arm(){if(this.enabled&&!this.paused&&this.active())this.timer=this.schedule(()=>{this.timer=null;this.step(1);},this.delay);}
  stop(){if(this.timer!==null)this.cancel(this.timer);this.timer=null;this.enabled=false;}
  step(direction=1){if(this.timer!==null)this.cancel(this.timer);this.timer=null;if(!this.enabled||!this.active())return;const index=SCENERY_MAPS.findIndex(map=>map.id===this.id);this.display(SCENERY_MAPS[(index+direction+SCENERY_MAPS.length)%SCENERY_MAPS.length].id);this.arm();}
  choose(id){this.start(id);}
  setPaused(value){this.paused=value;if(this.timer!==null)this.cancel(this.timer);this.timer=null;this.arm();}
}
