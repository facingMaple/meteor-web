import {parseAct} from './native-combat.js';
import {parseNativeAnimation} from './native-character.js';
import {loadGmc} from './gmc-loader.js';

export {DUAL_SWORD_SELECTION,DUAL_SWORD_ITEM_ID,DUAL_SWORD_ITEM,nativeWeaponFamily,selectedWeapon,dualSwordMoves} from './weapon-selections.js';
import {DUAL_SWORD_SELECTION} from './weapon-selections.js';
const ROOT=new URL('./assets/mods/suchou-dual-sword/',import.meta.url);
let promise;
export function loadDualSwordProfile(){
 return promise ||= Promise.all(['combat.json','manifest.json','character.act','animation-tail.bin'].map(async name=>{
  const url=new URL(name,ROOT);
  if(name.endsWith('.json'))url.search='?v=forge-v1-suchou-act2';
  const r=await fetch(url);if(!r.ok)throw new Error('双剑资源读取失败：'+name);
  return name.endsWith('.json')?r.json():name.endsWith('.bin')?r.arrayBuffer():r.text();
 })).then(([combat,manifest,act,tail])=>{
  if(combat.version!==1||combat.id!==DUAL_SWORD_SELECTION||tail.byteLength!==(combat.animation.frames-combat.animation.baseFrames)*combat.animation.stride)throw new Error('双剑动作包不完整');
  const effects=Object.fromEntries(Object.entries(manifest.effects).map(([id,e])=>[id,{...e,nodes:e.nodes.map(n=>n.type==='MODEL'?{...n,model:'suchou-'+n.model}:n)}]));
  const textures=Object.fromEntries(Object.entries(manifest.textures).map(([id,t])=>[id,{...t,...(t.url?{url:new URL(t.url,ROOT).href}:{})}]));
  return {combat,manifest:{...manifest,effects,textures},actions:parseAct(act,{file:'suchou-dual-sword/character.act'}),tail,animations:new WeakMap()};
 }).catch(error=>{promise=null;throw error;});
}
export function dualSwordAnimation(base,profile){
 if(profile.animations.has(base))return profile.animations.get(base);
 const a=profile.combat.animation;
 if(base.frameCount!==a.baseFrames||base.stride!==a.stride||base.boneCount!==a.bones||base.dummyCount!==a.dummies)throw new Error('双剑动作与当前骨架不匹配');
 const buffer=new ArrayBuffer(base.buffer.byteLength+profile.tail.byteLength),bytes=new Uint8Array(buffer);
 bytes.set(base.bytes);bytes.set(new Uint8Array(profile.tail),base.bytes.length);new DataView(buffer).setUint32(13,a.frames,true);
 const animation=parseNativeAnimation(buffer);profile.animations.set(base,animation);return animation;
}
export function dualSwordCombat(base,profile){
 const poses=new Map(base.poses),moveRecords=new Map(base.moveRecords),itemRecords=new Map(base.itemRecords);
 for(const p of profile.combat.poses)poses.set(p.id,p);
 for(const r of profile.combat.moveRecords)moveRecords.set(r.id,r);
 for(const r of profile.combat.itemRecords)itemRecords.set(r.id,r);
 return {...base,poses,moveRecords,itemRecords,actions:profile.actions,moveCatalog:profile.combat.moves,getPose:id=>poses.get(Number(id)),profile:DUAL_SWORD_SELECTION};
}
export async function loadDualSwordModel(id,profile){
 const key=id.replace(/^suchou-/,''),entry=profile.manifest.models[key];if(!entry)throw new Error('双剑模型缺失：'+id);
 const textureMap=Object.fromEntries(Object.entries(entry.textures).map(([name,key])=>[name,profile.manifest.textures[key].url]));
 return loadGmc(new URL(entry.url,ROOT).href,{name:id,source:'宿仇4 V4.38/cmodel/'+key,scale:1,groundZ:0,unlit:true,skipEffects:false,textureMap,desText:entry.description});
}
// Namespaced EF/textures are merged only after the user selects this weapon.
export function registerDualSwordEffects(target,profile){
 if(!target)return;
 Object.assign(target.effects,profile.manifest.effects);Object.assign(target.textures,profile.manifest.textures);
 target.weaponAttachments={...target.weaponAttachments,...profile.manifest.weaponAttachments};
}
