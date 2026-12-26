import {parseAct} from './native-combat.js';
import {parseNativeAnimation} from './native-character.js';
import {loadGmc,loadGmb} from './gmc-loader.js';
import {DUAL_SWORD_SELECTION,SUCHOU_STYLE_CATALOG} from './weapon-selections.js';
import {loadDualSwordProfile,dualSwordAnimation,dualSwordCombat,loadDualSwordModel,registerDualSwordEffects} from './suchou-dual-sword.js';
const ROOT=new URL('./assets/mods/suchou-styles/',import.meta.url),cache=new Map();
export function loadSuchouStyle(id){
 if(id===DUAL_SWORD_SELECTION)return loadDualSwordProfile();
 if(!SUCHOU_STYLE_CATALOG[id])return Promise.reject(new Error('Unknown combat style '+id));
 if(!cache.has(id))cache.set(id,(async()=>{
  const root=new URL(id+'/',ROOT),read=async(name,type='json')=>{const r=await fetch(new URL(name,root));if(!r.ok)throw new Error('流派资源读取失败：'+name);return type==='bytes'?r.arrayBuffer():type==='text'?r.text():r.json();};
  const [combat,source,act,tail]=await Promise.all([read('combat.json?v=forge-v1-suchou-act2'),read('manifest.json?v=forge-v1-suchou-act2'),read('character.act','text'),read('animation-tail.bin','bytes')]);
  if(combat.version!==1||combat.id!==id||tail.byteLength!==(combat.animation.frames-combat.animation.baseFrames)*combat.animation.stride)throw new Error('流派动作包不完整');
  const prefix=`suchou-${id}-`,manifest={...source,effects:Object.fromEntries(Object.entries(source.effects).map(([id,e])=>[id,{...e,nodes:e.nodes.map(n=>n.type==='MODEL'?{...n,model:prefix+n.model}:n)}])),textures:Object.fromEntries(Object.entries(source.textures).map(([id,t])=>[id,{...t,...(t.url?{url:new URL(t.url,root).href}:{})}]))};
  const personal=combat.personal?parseNativeAnimation(await read(combat.personal.url,'bytes')):null;
  return {root,prefix,combat,manifest,actions:parseAct(act,{file:`${id}/character.act`}),tail,personal,animations:new WeakMap(),personalAnimations:new WeakMap()};
 })().catch(error=>{cache.delete(id);throw error;}));
 return cache.get(id);
}
export function suchouPersonalAnimation(base,profile){
 if(!profile.personal)return null;
 if(profile.personalAnimations.has(base))return profile.personalAnimations.get(base);
 const source=profile.personal,pad=profile.combat.personal.terminalFramePadding||0;
 if(base.boneCount!==source.boneCount||base.dummyCount!==source.dummyCount||base.fps!==source.fps||base.stride!==source.stride)throw Error('流派专属动作与人物骨架不匹配');
 const frames=base.frameCount+source.frameCount+pad,buffer=new ArrayBuffer(21+frames*base.stride),bytes=new Uint8Array(buffer),view=new DataView(buffer);
 bytes.set(base.bytes);bytes.set(source.bytes.subarray(21),base.bytes.length);view.setUint32(13,frames,true);
 for(let f=0;f<source.frameCount+pad;f++){
  const at=21+(base.frameCount+f)*base.stride;
  if(f>=source.frameCount)bytes.set(source.bytes.subarray(source.frameOffset(source.frameCount-1),source.frameOffset(source.frameCount-1)+base.stride),at);
  view.setUint32(at+4,base.frameCount+f,true);
 }
 const result=parseNativeAnimation(buffer);profile.personalAnimations.set(base,result);return result;
}
export function applySuchouAnimations(character,profile){
 const common=profile?dualSwordAnimation(character.animations[0],profile):null;
 const personal=profile?suchouPersonalAnimation(character.animations[1],profile):null;
 if(character.setCombatAnimations)character.setCombatAnimations(common,personal,profile?.combat.id==='taidao');
 else character.setCommonAnimation(common);
}
function shiftPersonalPose(pose,offset){
 const p=structuredClone(pose);for(const field of ['start','end','loopStart','loopEnd','entryFrame'])if(Number.isFinite(p[field])&&p[field]>=0)p[field]+=offset;
 const shift=node=>{for(const key of ['start','end','loopstart','loopend'])if(Number.isFinite(node.fields[key])&&node.fields[key]>=0)node.fields[key]+=offset;for(const child of node.blocks||[])shift(child);};shift(p.raw);
 for(const list of [p.phases,p.attacks,p.drags,p.cancels])for(const item of list)for(const field of ['start','end'])if(Number.isFinite(item[field])&&item[field]>=0)item[field]+=offset;
 return p;
}
export function suchouCombat(base,profile,personalFrameOffset=0){
 const data=dualSwordCombat(base,profile);data.profile=profile.combat.id;
 if(profile.personal)for(const p of profile.combat.poses)if(p.source===1)data.poses.set(p.id,shiftPersonalPose(p,personalFrameOffset));
 return data;
}
export async function loadSuchouModel(id,profile){
 if(profile.combat.id===DUAL_SWORD_SELECTION)return loadDualSwordModel(id,profile);
 const name=id.slice(profile.prefix.length),entry=profile.manifest.models[name];if(!entry)throw Error('流派模型缺失：'+id);
 const textureMap=Object.fromEntries(Object.entries(entry.textures).map(([name,key])=>[name,profile.manifest.textures[key].url]));
 const model=await(entry.format==='GMB'?loadGmb:loadGmc)(new URL(entry.url,profile.root).href,{name:id,source:profile.combat.source+'/'+name,scale:1,groundZ:0,unlit:true,skipEffects:false,textureMap,desText:entry.description});
 const sockets=profile.manifest.weaponAttachments[id];if(sockets)model.userData.qiankunGripAttachments=sockets;
 return model;
}
export {registerDualSwordEffects as registerSuchouEffects};
