// A bounded original-item adapter. Identity and effects come from preserved
// Meteor.res type-2 records, never from the rendered mesh's display name.
import { nativeEffectiveStat } from './native-combat.js';

export const NATIVE_ITEM_PICKUP_PROFILE = Object.freeze({
  radius: 1.8, verticalTolerance: 2,
  provenance: Object.freeze({
    effect: 'Meteor.res type2/id1 Item01 肉包: stat2 mode0 value300, valueOffset53204; 004d4d30 clamps current HP to 0..effective maxHP.',
    interaction: 'Browser adapter: grounded automatic proximity pickup plus optional manual assist, horizontal radius1.8 world units, vertical tolerance2; exact EXE range/state gates remain unverified.',
    fullHp: 'Browser adapter: keep positive immediate HP/rage items when that resource is full; original full-HP consumption remains unverified.',
    scope: 'World RES records1/2/3/4/5/7/8/16/17/18/27/28/29/30/31/32/33/39, refinement crystals9/23/24/25/26 and available original weapons. Crystal parameter17 selects the held weapon family variant. Parameter13 supplies the respawn delay for crystals and story jug buns.'
  })
});

const normalizedModel = value => String(value ?? '').replace(/^"|"$/g, '').toLowerCase();
const disabled = value => value === false || value === 0 || /^(0|false)$/i.test(String(value));
const records = value => value instanceof Map ? value.values() : value || [];

// Bounded Perform("use") bridge for original story missions. The
// source parameters2/8 give lifetime/rate; effect words3/4 give period/type.
// 004d59d0 refreshes an existing type2 item instead of stacking it,
// 004d5020 expires it, 004d4e30 applies periodic HP changes. The server
// 004b1e16 and client0048af49 pass float32(.2) to this dedicated update.
// Web frames bridge to those steps; complete EF presentation is pending.
export const NATIVE_ITEM_UPDATE_SECONDS = .2;
export const PICKUP_CUE_SECONDS = .8;
const nativeItemStep = Math.fround(NATIVE_ITEM_UPDATE_SECONDS);
const itemClocks = new WeakMap();
export const NATIVE_SCRIPT_ITEM_PROVENANCE = Object.freeze({
  values: 'Original Meteor.res type2/id4 attack+25 for600/10 seconds; id11 HP-10 every3 seconds for150/10 seconds; id12 HP-10 every2 seconds for600/10 seconds; id14 HP-10 every5 seconds for99999/10 seconds; id15 immediate HP+5000; id19 attack+150 and id20 maxHP+6999 for99999/10 seconds; id22 immediate rage-20.',
  native: 'Meteor.exe 004d59d0 duplicate refresh, 004d5020 duration/rate, 004d4e30 period*10 with float10 at005a84ac; 004d4d30 clamps HP/stat2 to maxHP/stat1 and rage/stat6 to maxRage/stat7. 004d4a70 initializes stat7 to100.',
  attack: '004af630 applies type3 parameter16 only after HP damage and victim rage gain, on an unguarded surviving target; 004d5fc0 resolves the type2 record, server004afcf0 applies it through004d59d0.',
  self: '004cff30 saves type3 parameter18 at controller+524 and flushes it on an accepted ACT request in state2;004ce410 passes2 to004dc8c0 for End-floor(frame)<2. Web applies it once at that final-frame gate or the accepted original cancel window, never on early input buffering alone; the native manager+210 message scheduling is not reproduced.',
  rageSkills: 'Original type2/id21 immediate rage-10; id41 stat5 mode1 value150 for900/10 seconds; id34 attack+40 for900/10 seconds; id40 defense+20 for1200/10 seconds; id37 immediate rage-5; id13 stat5 mode1 value30 for600/10 seconds. Actor004efb00 message26 queries stat5;004cd3a0 scales ordinary-air acceleration and speed gate by nonzero stat5×.01. Ground stride calibration and network scheduling remain Web adapters.',
  timing: '004b1e16 server and0048af49 client pass float32(.2). Each step expires before applying periodic effects;004d4e30 tests the old integer counter before adding trunc(counter+10*dt), applies at most once and resets to0. Web elapsed frames bridge to this source cadence; original wall-clock phase/network scheduling remain unverified.',
  maxHp: '004d5e30 stat1 adds the active modifier; removal restores maxHP without an invented immediate current-HP adjustment. 004d4d30 clamps the next HP adjustment.',
  invisibility: 'Stat10: item7 for60s, item36 for120s;004c0020 serializes it,004fc980 rejects discovery,0048aeb0 invokes005591b0 with model default alpha0.1. Cached enemy retention remains independent.',
  pending: 'None of ids4/7/14/15/19/20 is an immediate rage effect. Poison removal is not inferred from item names.',
  visuals: 'Pickup cues and persistent status effects use Web visuals. Wearables attach to the displayed character rig.'
});

const scriptItemSpecs = new Map([
  // Suchou taidao hard skin: source item45, defense+10 for600/10s.
  [45, {statKey:4,value:10,lifetime:600,rate:10,effectType:-1,period:0,kind:'modifier'}],
  // Suchou dual-sword item60: source RES, HP+20 periodic,190/10s.
  [60, {statKey:2,value:20,lifetime:190,rate:10,effectType:1,period:1,kind:'periodic'}],
  [7, { statKey:10,value:1,lifetime:600,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [36, { statKey:10,value:1,lifetime:1200,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [10, { statKey:5,mode:1,value:50,lifetime:150,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [2, { statKey:1,value:500,lifetime:6000,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [3, { statKey:4,value:20,lifetime:900,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [5, { statKey:5,mode:1,value:150,lifetime:600,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [8, { statKey:6,value:100,lifetime:0,rate:0,effectType:0,period:0,kind:'immediate' }],
  [16, { statKey:2,value:500,lifetime:0,rate:0,effectType:0,period:0,kind:'immediate' }],
  [17, { statKey:2,value:100,lifetime:0,rate:0,effectType:0,period:0,kind:'immediate' }],
  [18, { statKey:2,value:-10,lifetime:300,rate:10,effectType:1,period:5,kind:'periodic' }],
  [27, { statKey:1,value:6999,lifetime:600,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [28, { statKey:6,value:25,lifetime:0,rate:0,effectType:0,period:0,kind:'immediate' }],
  [29, { statKey:4,value:100,lifetime:99999,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [30, { statKey:3,value:125,lifetime:99999,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [31, { statKey:5,mode:1,value:150,lifetime:99999,rate:10,effectType:-1,period:0,kind:'modifier' }],
  [32, { statKey:2,value:50,lifetime:99999,rate:10,effectType:99999,period:0,kind:'periodic',retained:1 }],
  [33, { statKey:6,value:1,lifetime:99999,rate:10,effectType:99999,period:0,kind:'periodic',retained:1 }],
  [39, { statKey:6,value:1,lifetime:99999,rate:10,effectType:99999,period:1,kind:'periodic',retained:1 }],
  [4, { statKey: 3, value: 25, lifetime: 600, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [11, { statKey: 2, value: -10, lifetime: 150, rate: 10, effectType: 1, period: 3, kind: 'periodic' }],
  [12, { statKey: 2, value: -10, lifetime: 600, rate: 10, effectType: 1, period: 2, kind: 'periodic' }],
  [13, { statKey: 5, mode: 1, value: 30, lifetime: 600, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [14, { statKey: 2, value: -10, lifetime: 99999, rate: 10, effectType: 1, period: 5, kind: 'periodic' }],
  [15, { statKey: 2, value: 5000, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [19, { statKey: 3, value: 150, lifetime: 99999, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [20, { statKey: 1, value: 6999, lifetime: 99999, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [21, { statKey: 6, value: -10, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [41, { statKey: 5, mode: 1, value: 150, lifetime: 900, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [22, { statKey: 6, value: -20, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [34, { statKey: 3, value: 40, lifetime: 900, rate: 10, effectType: -1, period: 0, kind: 'modifier' }],
  [37, { statKey: 6, value: -5, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [38, { statKey: 6, value: -40, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [35, { statKey: 2, value: -99999, lifetime: 0, rate: 0, effectType: 0, period: 0, kind: 'immediate' }],
  [40, { statKey: 4, value: 20, lifetime: 1200, rate: 10, effectType: -1, period: 0, kind: 'modifier' }]
]);
const maxHpBeforeScriptItems = new WeakMap();

export function nativeScriptItemEffect(record) {
  const spec = scriptItemSpecs.get(record?.id);
  if (record?.type !== 2 || !spec || record.effects?.length !== 1) return null;
  const effect = record.effects[0], parameter = key => record.parameters?.find(p => p.words[0] === key)?.words[1];
  if (parameter(1) !== spec.lifetime || parameter(2) !== spec.lifetime || parameter(8) !== spec.rate ||
      effect.words?.[0] !== 2 || effect.words[1] !== 0 || effect.statKey !== spec.statKey || effect.words[2] !== spec.statKey ||
      effect.words[3] !== spec.period || effect.words[4] !== spec.effectType || effect.mode !== (spec.mode ?? 0) || effect.words[5] !== (spec.mode ?? 0) ||
      effect.value !== spec.value || effect.words[6] !== spec.value || effect.words[7] !== (spec.retained ?? Number(spec.kind === 'modifier'))) return null;
  return { id: record.id, name: record.name, record, kind: spec.kind, statKey: spec.statKey,
    duration: spec.rate ? spec.lifetime / spec.rate : 0, lifetime: spec.lifetime, rate: spec.rate,
    period: spec.kind === 'periodic' ? spec.period : null, value: effect.value };
}

export function nativeItemStatusSnapshot(item) {
  return { id: item.id, name: item.name, statKey: item.statKey, remaining: item.remaining, value: item.value,
    period: item.period || (item.kind === 'periodic' ? NATIVE_ITEM_UPDATE_SECONDS : 0) };
}

export function nativeRageMaximum(actor) {
  return nativeEffectiveStat(7, actor.nativeStats?.[7] ?? 100, [actor.weaponRecord, ...(actor.activeItems || [])]);
}

export function nativeIsInvisible(actor) {
  if(!actor)return false;
  if(actor.networkItemStatuses)return actor.networkItemStatuses.some(item=>item.statKey===10&&item.value!==0&&item.remaining>0);
  return nativeEffectiveStat(10,actor.nativeStats?.[10]??0,[actor.weaponRecord,...(actor.activeItems||[])])!==0;
}

// Apply original weapon and active-item stat5 modifiers once to the host's
// unmodified stride baseline, preserving native additive integer arithmetic.
export function nativeMovementScale(actor) {
  const basis = actor.nativeStats?.[5] ?? 100;
  return basis > 0 ? nativeEffectiveStat(5, basis, [actor.weaponRecord,...(actor.activeItems || [])]) / basis : 1;
}
// Controller message26 reaches actor004efb00 case0x1a, querying stat5;
// 004cd49b uses nonzero returned integer×.01, otherwise leaves default1.
export function nativeAirMovementScale(actor){
  const value=nativeEffectiveStat(5,actor.nativeStats?.[5]??100,[actor.weaponRecord,...(actor.activeItems||[])]);
  return value===0?1:value/100;
}

function syncScriptMaxHp(actor) {
  if (!maxHpBeforeScriptItems.has(actor)) return;
  actor.maxHp = Math.max(0, maxHpBeforeScriptItems.get(actor) + (actor.scriptItems || [])
    .filter(item => item.statKey === 1 && item.kind === 'modifier').reduce((sum, item) => sum + item.value, 0));
  if (!(actor.scriptItems || []).some(item => item.statKey === 1 && item.kind === 'modifier')) maxHpBeforeScriptItems.delete(actor);
}

export function useNativeScriptItem(actor, record) {
  const effect = nativeScriptItemEffect(record);
  if (!effect || !actor || actor.dead || actor.disposed || actor.scriptRemoved || !(actor.hp > 0)) return null;
  if (effect.kind === 'immediate') {
    if (effect.statKey === 6) {
      const before = actor.rage || 0;
      actor.rage = Math.max(0, Math.min(nativeRageMaximum(actor), before + effect.value));
      return { ...effect, refreshed: false, rageBefore: before, rageAfter: actor.rage, drained: before - actor.rage };
    }
    if (!Number.isFinite(actor.maxHp) || actor.maxHp <= 0) return null;
    const before = actor.hp; actor.hp = Math.max(0, Math.min(actor.maxHp, before + effect.value));
    return { ...effect, refreshed: false, hpBefore: before, hpAfter: actor.hp, healed: actor.hp - before };
  }
  if (effect.statKey === 1 && !maxHpBeforeScriptItems.has(actor)) {
    if (!Number.isFinite(actor.maxHp) || actor.maxHp <= 0) return null;
    maxHpBeforeScriptItems.set(actor, actor.maxHp);
  }
  actor.scriptItems ||= []; actor.activeItems ||= [];
  const existing = actor.scriptItems.find(item => item.id === effect.id);
  if (existing) { existing.remainingTicks = effect.lifetime; existing.remaining = effect.duration; return { ...effect, refreshed: true }; }
  actor.scriptItems.push({ ...effect, remaining: effect.duration, remainingTicks: effect.lifetime, counter: 0, accumulator: 0 });
  actor.activeItems.push(record); syncScriptMaxHp(actor); return { ...effect, refreshed: false };
}

// The caller preserves the source guard/alive gates and damage→rage→item
// order. Only items whose stat consumers are implemented above can apply.
export function useNativeAttackItem(actor, moveRecord, itemRecords) {
  if (moveRecord?.type !== 3) return null;
  const itemId = moveRecord.parameters?.find(parameter => parameter.words?.[0] === 16)?.words[1];
  return useNativeScriptItem(actor, itemRecords?.get(itemId));
}

export function useNativeSelfItem(actor, moveRecord, itemRecords) {
  if (moveRecord?.type !== 3) return null;
  const itemId = moveRecord.parameters?.find(parameter => parameter.words?.[0] === 18)?.words[1];
  return useNativeScriptItem(actor, itemRecords?.get(itemId));
}

export function updateNativeScriptItems(actor, dt, onTick = () => {}, { time } = {}) {
  if (!actor || actor.dead || actor.disposed || actor.scriptRemoved || !Number.isFinite(dt) || !(dt > 0)) return;
  // Shared game time keeps actors on the same item phase. Standalone users
  // retain elapsed time between calls even when no item is currently active.
  const elapsed = itemClocks.get(actor) || 0, end = Number.isFinite(time) ? time : elapsed + dt;
  const begin = Number.isFinite(time) ? time - dt : elapsed;
  itemClocks.set(actor, end);
  const stepIndex = seconds => Math.floor((seconds + 1e-9) / NATIVE_ITEM_UPDATE_SECONDS);
  const steps = Math.max(0, stepIndex(end) - stepIndex(begin));
  for (let step = 0; step < steps && actor.hp > 0 && actor.scriptItems?.length; step++) {
    for (const item of [...actor.scriptItems]) {
      const lifetimeDelta = item.rate * nativeItemStep;
      // 004d50b1..c3: finite less-or-equal expires before the stat update.
      if (item.remainingTicks <= lifetimeDelta) {
        actor.scriptItems = actor.scriptItems.filter(active => active !== item);
        actor.activeItems = (actor.activeItems || []).filter(record => record !== item.record);
        continue;
      }
      item.remainingTicks -= Math.trunc(lifetimeDelta); item.remaining = item.remainingTicks / item.rate;
      if (item.kind === 'periodic') {
        if (item.counter < item.period * 10) item.counter = Math.trunc(item.counter + 10 * nativeItemStep);
        else {
          item.counter = 0;
          const hpBefore = actor.hp;
          const rageBefore = actor.rage || 0;
          if (item.statKey === 6) actor.rage = Math.max(0, Math.min(nativeRageMaximum(actor), rageBefore + item.value));
          else actor.hp = Math.max(0, Math.min(actor.maxHp, hpBefore + item.value));
          onTick({ itemId: item.id, name: item.name, hpBefore, hpAfter: actor.hp, amount: hpBefore - actor.hp,
            rageGained: (actor.rage || 0) - rageBefore });
        }
        item.accumulator = item.counter / 10;
      }
      if (actor.hp <= 0) break;
    }
    syncScriptMaxHp(actor);
  }
}

export function clearNativeScriptItems(actor) {
  const applied = new Set((actor.scriptItems || []).map(item => item.record));
  actor.activeItems = (actor.activeItems || []).filter(record => !applied.has(record)); actor.scriptItems = []; itemClocks.delete(actor); syncScriptMaxHp(actor);
}

export function nativeMeatbunEffect(record) {
  if (record?.type !== 2 || record.id !== 1 || normalizedModel(record.model) !== 'item01' || record.effects?.length !== 1) return null;
  const effect = record.effects[0];
  if (effect.statKey !== 2 || effect.mode !== 0 || effect.words?.[4] !== 0 || !Number.isInteger(effect.value) || effect.value <= 0) return null;
  return { itemId: record.id, name: record.name, model: normalizedModel(record.model), heal: effect.value, recordOffset: record.offset, valueOffset: effect.valueOffset };
}

const worldItemIds=new Set([2,3,4,5,7,8,16,17,18,27,28,29,30,31,32,33,39]);
const jugBunIds = new Set([1, 16, 17, 18]);
function itemRespawnSeconds(record) {
  const delay = record.parameters?.find(parameter => parameter.words[0] === 13)?.words[1];
  return Number.isFinite(delay) && delay > 0 ? delay : 0;
}

const refinementModels = new Map([[9, 'item09'], [23, 'item0901'], [24, 'item0902'], [25, 'item0903'], [26, 'item0904']]);
export function nativeRefinementEffect(record) {
  if (record?.type !== 2 || normalizedModel(record.model) !== refinementModels.get(record.id)) return null;
  const variant = record.parameters?.find(parameter => parameter.words[0] === 17)?.words[1];
  const respawn = itemRespawnSeconds(record);
  if (!Number.isInteger(variant) || variant < 0 || variant > 4 || !respawn) return null;
  return { kind: 'refinement', itemId: record.id, name: record.name, model: normalizedModel(record.model),
    variant, respawn, record, recordOffset: record.offset, description: '炼化当前兵器' };
}
export function nativeWorldItemEffect(record){
  const refinement = nativeRefinementEffect(record);
  if (refinement) return refinement;
  const bun=nativeMeatbunEffect(record);
  if(bun)return {...bun,record,kind:'immediate',statKey:2,value:bun.heal,duration:0,description:`气血 +${bun.heal}`};
  const model = normalizedModel(record?.model);
  if(!worldItemIds.has(record?.id)||!(record.id===39 ? model==='hot' : /^item\d+$/.test(model)))return null;
  const effect=nativeScriptItemEffect(record);if(!effect)return null;
  const heal=effect.kind==='immediate'&&effect.statKey===2&&effect.value>0?effect.value:0;
  const stat={1:'气血上限',2:'气血',3:'攻击',4:'防御',5:'移速',6:'怒气',10:'隐身'}[effect.statKey];
  const value=effect.statKey===10?'生效':effect.statKey===5?`${effect.value}%`:`${effect.value>0?'+':''}${effect.value}`;
  const description=effect.kind==='periodic'?`每${effect.period || NATIVE_ITEM_UPDATE_SECONDS}秒${stat} ${value} · ${effect.duration}秒`:`${stat} ${value}${effect.duration?` · ${effect.duration}秒`:''}`;
  return {...effect,itemId:record.id,model:normalizedModel(record.model),heal,recordOffset:record.offset,valueOffset:record.effects[0].valueOffset,description};
}

export function nativePickupCue(result) {
  const detail = result.healed > 0 ? `气血 +${result.healed}` :
    result.rageGained > 0 ? `怒气 +${result.rageGained}` : result.description;
  const effect = result.healed > 0 ? 'heal' : result.rageGained > 0 ? 'rage' :
    result.kind === 'refinement' ? 'refine' : result.kind === 'weapon' ? 'weapon' : null;
  return { effect, text: `${result.name} · ${detail}${result.refreshed ? '（已刷新）' : ''}` };
}

export class NativeItemSystem {
  constructor({ itemRecords, weaponItems = [], getInstances = () => [], canReach = () => true, onPickup = () => {}, onRefine = async () => false, profile = NATIVE_ITEM_PICKUP_PROFILE } = {}) {
    this.getInstances = getInstances; this.canReach = canReach; this.onPickup = onPickup; this.profile = profile;
    this.itemsByModel = new Map(); this.consumed = new WeakSet(); this.disposed = false;
    this.consumedNames=new Set();this.visuals=new Map();
    this.onRefine = onRefine;
    this.weaponItems = new Map([...records(weaponItems)].filter(item => item.available).map(item => [Number(item.itemId), item]));
    this.pending = new WeakSet(); this.pendingActors = new WeakSet(); this.respawns = new Map(); this.epoch = 0;
    for (const record of records(itemRecords)) {
      const effect = nativeWorldItemEffect(record); if (effect) this.itemsByModel.set(effect.model, effect);
    }
    for(const item of records(weaponItems))if(item.available)this.itemsByModel.set(normalizedModel(item.modelId),{kind:'weapon',itemId:Number(item.itemId),name:item.name,description:'收为副兵器',record:item});
  }
  peek(actor, mode) {
    if (this.disposed || !actor?.root?.position || this.pendingActors.has(actor) || actor.dead || actor.disposed || actor.scriptRemoved || actor.scriptInputBlocked || actor.switchingWeapon || !Number.isFinite(actor.hp) || actor.hp <= 0 || !Number.isFinite(actor.maxHp) || actor.maxHp <= 0) return null;
    const origin = actor.root.position, candidates = [];
    for (const instance of this.getInstances() || []) {
      if (!instance?.root?.position || this.pending.has(instance) || this.consumed.has(instance) || disabled(instance.attributes?.active) || disabled(instance.attributes?.interactive)) continue;
      const effect = this.itemsByModel.get(normalizedModel(instance.source?.properties?.model)); if (!effect) continue;
      // Exclude equipment before ranking so nearby consumables remain reachable.
      if (mode === 'network' && (effect.kind === 'weapon' || effect.kind === 'refinement')) continue;
      const point = instance.root.position, distance = Math.hypot(point.x - origin.x, point.z - origin.z);
      if(instance.dropOwner===actor){if(distance<=this.profile.radius+.1)continue;instance.dropOwner=null;}
      if (distance > this.profile.radius || Math.abs(point.y - origin.y) > this.profile.verticalTolerance) continue;
      const fullHp=effect.heal>0&&actor.hp>=actor.maxHp;
      const fullRage=effect.kind==='immediate'&&effect.statKey===6&&(actor.rage||0)>=nativeRageMaximum(actor);
      const fullWeapons=effect.kind==='weapon'&&Number.isInteger(actor.weapon2Id)&&actor.weapon2Id>0;
      let weapon;
      if (effect.kind === 'refinement') {
        const current = this.weaponItems.get(actor.weaponId);
        const model = normalizedModel(current?.modelId).replace(/_\d+([rl]?)$/, `_${effect.variant}$1`);
        weapon = [...this.weaponItems.values()].find(item => normalizedModel(item.modelId) === model);
        if (!weapon || weapon.itemId === actor.weaponId) continue;
      }
      candidates.push({ ...effect, weapon, instance, objectName: instance.name, distance, full:fullHp||fullRage||fullWeapons,fullReason:fullWeapons?'full-weapons':fullRage?'full-rage':'full-hp', provenance: this.profile.provenance });
    }
    candidates.sort((a, b) => a.distance - b.distance || a.objectName.localeCompare(b.objectName));
    const reachable=candidates.filter(candidate=>this.canReach(actor,candidate.instance));
    return reachable.find(candidate=>!candidate.full)||reachable[0]||null;
  }
  tryPickup(actor, mode = 'story') {
    const candidate = this.peek(actor, mode);
    if (!candidate) return { ok: false, reason: 'no-item', healed: 0 };
    if (candidate.full) return { ok: false, reason: candidate.fullReason, healed: 0, candidate };
    if (candidate.kind === 'refinement') return this._refine(actor, candidate);
    // Native stat2/current HP is clamped by stat1/max HP (004d4d30).
    const before=actor.hp,rageBefore=actor.rage||0;
    let applied;
    if(candidate.kind==='weapon'){actor.weapon2Id=candidate.itemId;applied={refreshed:false};}
    else if(candidate.itemId===1){actor.hp=Math.max(0,Math.min(actor.maxHp,before+candidate.heal));applied={refreshed:false};}
    else applied=useNativeScriptItem(actor,candidate.record);
    if(!applied)return {ok:false,reason:'unsupported-effect',healed:0};
    // jug.pst activates one placed drop. Respawn that instance without rerolling the jar.
    if (mode === 'story' && candidate.kind !== 'weapon' && jugBunIds.has(candidate.itemId) && /^D_itR?Jug\d+$/i.test(candidate.objectName)) {
      candidate.respawn = itemRespawnSeconds(candidate.record);
    }
    return this._commitPickup(candidate, actor, applied, before, rageBefore);
  }
  async _refine(actor, candidate) {
    const epoch = this.epoch, weaponId = actor.weaponId, instance = candidate.instance;
    const pending = this.pending, pendingActors = this.pendingActors;
    pending.add(instance); pendingActors.add(actor);
    const valid = () => epoch === this.epoch && !this.disposed && !actor.dead && !actor.disposed && !actor.scriptRemoved &&
      !disabled(instance.attributes?.active) && !disabled(instance.attributes?.interactive);
    try {
      const applied = await this.onRefine(actor, candidate, () => valid() && actor.weaponId === weaponId);
      if (!applied || !valid()) return { ok: false, reason: 'refinement-cancelled', healed: 0 };
      return this._commitPickup(candidate, actor, { refreshed: false }, actor.hp, actor.rage || 0);
    } catch (error) {
      console.warn('炼化兵器未能完成', error);
      return { ok: false, reason: 'refinement-failed', healed: 0 };
    } finally {
      pending.delete(instance); pendingActors.delete(actor);
    }
  }
  _commitPickup(candidate, actor, applied, before, rageBefore) {
    const after=actor.hp;
    const instance = candidate.instance;
    if (candidate.respawn > 0) {
      this.respawns.set(instance, { remaining: candidate.respawn, active: instance.attributes?.active ?? 1, interactive: instance.attributes?.interactive ?? 1 });
    }
    this.consumed.add(instance);
    if(!instance.weaponId)this.consumedNames.add(instance.name);
    instance.attributes ||= {}; instance.attributes.active = 0; instance.attributes.interactive = 0; instance.attributes.collision = 0;
    if (instance.setActive) instance.setActive(false); else instance.root.visible = false;
    instance.setCollision?.(false);
    const result = { ok: true, reason: 'picked-up', itemId: candidate.itemId, name: candidate.name, objectName: candidate.objectName,
      healed: after - before, hpBefore: before, hpAfter: after, maxHp: actor.maxHp, effectValue: candidate.value,
      description:candidate.kind==='refinement'?candidate.weapon.name:candidate.description,kind:candidate.kind,statKey:candidate.statKey,duration:candidate.duration,refreshed:applied.refreshed,rageGained:(actor.rage||0)-rageBefore,actor,
      recordOffset: candidate.recordOffset, valueOffset: candidate.valueOffset, instance, provenance: this.profile.provenance };
    this.onPickup(result); return result;
  }
  prepareWorld(dt = 0) {
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    for (const [instance, state] of this.respawns) {
      state.remaining -= step;
      if (state.remaining > 1e-9) continue;
      instance.attributes.active = state.active; instance.attributes.interactive = state.interactive;
      if (instance.setActive) instance.setActive(!!state.active); else instance.root.visible = !!state.active;
      instance.setCollision?.(false);
      this.consumed.delete(instance); this.consumedNames.delete(instance.name); this.respawns.delete(instance);
    }
    for(const instance of this.getInstances()||[])if(this.itemsByModel.has(normalizedModel(instance.source?.properties?.model)))instance.setCollision?.(false);
  }
  updateVisuals(time){
    for(const instance of this.getInstances()||[]){
      if(!this.itemsByModel.has(normalizedModel(instance.source?.properties?.model)))continue;
      const model=instance.model;if(!model||instance.asset?.animation||disabled(instance.attributes?.active))continue;
      if(!this.visuals.has(instance))this.visuals.set(instance,{model,position:model.position.clone(),quaternion:model.quaternion.clone()});
      const base=this.visuals.get(instance);model.position.copy(base.position);model.position.y+=Math.sin(time*2)*.12/(instance.root.scale.y||1);
      model.quaternion.copy(base.quaternion);model.rotateY(time);model.updateMatrixWorld(true);
    }
  }
  reset() { this.epoch++; this.pending = new WeakSet(); this.pendingActors = new WeakSet(); this.respawns.clear(); this.consumed = new WeakSet();this.consumedNames.clear();for(const base of this.visuals.values()){base.model.position.copy(base.position);base.model.quaternion.copy(base.quaternion);}this.visuals.clear(); }
  dispose() { this.reset(); this.disposed = true; }
}
