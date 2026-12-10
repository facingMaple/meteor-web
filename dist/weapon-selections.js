// Player choices can share a native control family while retaining independent combat data.
export const DUAL_SWORD_SELECTION = 'dual-sword';
// This local item id is deliberately outside the native RES/inventory ids.
export const DUAL_SWORD_ITEM_ID = 10078;
export const DUAL_SWORD_ITEM = Object.freeze({itemId:DUAL_SWORD_ITEM_ID,name:'双剑',modelId:'w8_6r',modelIds:['suchou-w8_6r','suchou-w8_6l'],available:true,combatProfile:DUAL_SWORD_SELECTION});
export const nativeWeaponFamily = selection => selection === DUAL_SWORD_SELECTION ? 'dual' : SUCHOU_STYLE_CATALOG[selection]?.family || selection;
export const selectedWeapon = actor => actor?.weaponSelection || actor?.weapon;
export const dualSwordMoves = moves => moves.filter(m=>m.weapon==='dual').map(m=>({...m,id:'dual-sword-'+m.poseId,...(m.poseId===557?{name:'凤凰涅槃',help:'双剑专属招式，自动衔接后续攻击。'}:{help:'双剑专属动作。'+(m.help||'')})}));

export {SUCHOU_STYLE_CATALOG} from './suchou-style-catalog.js';
import {SUCHOU_STYLE_CATALOG} from './suchou-style-catalog.js';
export const SUCHOU_STYLE_ITEMS=Object.freeze(Object.values(SUCHOU_STYLE_CATALOG).map(style=>Object.freeze({itemId:style.itemId,name:style.name,modelId:style.modelIds[0],modelIds:style.modelIds.map(id=>`suchou-${style.id}-${id}`),available:true,combatProfile:style.id})));
export const styleItemId=selection=>selection===DUAL_SWORD_SELECTION?DUAL_SWORD_ITEM_ID:SUCHOU_STYLE_CATALOG[selection]?.itemId;
export const isSuchouStyle=selection=>selection===DUAL_SWORD_SELECTION||Object.hasOwn(SUCHOU_STYLE_CATALOG,selection);
export const styleMoves=(selection,catalog)=>selection===DUAL_SWORD_SELECTION?dualSwordMoves(catalog):SUCHOU_STYLE_CATALOG[selection]?.moves;
export function styleModelSelection(model){return Object.keys(SUCHOU_STYLE_CATALOG).find(id=>model.startsWith(`suchou-${id}-`));}
