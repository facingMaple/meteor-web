import { FEATURED_APPEARANCES } from './character-appearances.js';
import { NATIVE_APPEARANCES, NATIVE_CHARACTERS, SELECTABLE_ORIGINALS, resolveCharacterAppearance } from './character-catalog.js';
import { NATIVE_WEAPON_MENU } from './native-weapon-menu.js';
import { nativeWeaponAppearance } from './native-weapon-appearances.js';

export const TRAINING_ENEMY_COUNT = Object.freeze({ min: 0, max: 6, defaultValue: 2 });
// 默认战场：四方阵的太极盘材质变体（sn06bg），清单加载后由 app.js 覆盖展示文案。
export const DEFAULT_TRAINING_MAP = 'sn06bg';
export const DEFAULT_TRAINING_DIFFICULTY = 'hard';
export const TRAINING_RAGE_DEFAULT_VERSION = 1;

// Practice defaults are separate from the saved story and online loadout.
export function trainingLoadout(prefs = {}) {
  const weaponAppearances = { ...prefs.weaponAppearances };
  // Older profiles also recorded 'original' when the sword was never changed.
  if (!weaponAppearances.sword || (weaponAppearances.sword === 'original' && !prefs.swordAppearanceSelected)) {
    weaponAppearances.sword = 'meteor-feixi-sword';
  }
  return {
    character: prefs.characterSelected ? prefs.character : NATIVE_APPEARANCES.liuruyan.characterId,
    characterAppearance: prefs.characterSelected ? prefs.characterAppearance : 'liuruyan',
    weapon: prefs.weapon ?? 'sword',
    weaponAppearances,
    map: prefs.map ?? DEFAULT_TRAINING_MAP
  };
}

// Older releases saved the former false default without an explicit choice.
// Apply the new default once, then respect the player's saved switch setting.
export function trainingInfiniteRagePreference(saved) {
  return saved?.trainingRageDefault === TRAINING_RAGE_DEFAULT_VERSION && typeof saved.infiniteRage === 'boolean'
    ? saved.infiniteRage : true;
}

export const TRAINING_OPPONENTS = Object.freeze({
  featured: Object.freeze(FEATURED_APPEARANCES.filter(id => !NATIVE_APPEARANCES[id].trial).map(id =>
    Object.freeze({ key: id, character: NATIVE_APPEARANCES[id].characterId, characterAppearance: id }))),
  original: Object.freeze(SELECTABLE_ORIGINALS.map(({ id }) =>
    Object.freeze({ key: `original:${id}`, character: id, characterAppearance: 'original' })))
});
const opponentsByKey = new Map([...TRAINING_OPPONENTS.featured, ...TRAINING_OPPONENTS.original].map(option => [option.key, option]));

const replacements = new Map(NATIVE_CHARACTERS.filter(actor => actor.replacement)
  .map(actor => [`original:${actor.id}`, actor.replacement]));
const opponentKey = key => replacements.get(key) ?? resolveCharacterAppearance(key);

// If a profile already contains both choices, keep the new loadout.
function opponentSettings(saved) {
  const result = { ...saved };
  for (const [oldKey, key] of replacements) {
    if (Object.hasOwn(result, oldKey) && !Object.hasOwn(result, key)) result[key] = result[oldKey];
    delete result[oldKey];
  }
  return result;
}

export function trainingEnemyCount(value) {
  const { min, max, defaultValue } = TRAINING_ENEMY_COUNT;
  const count = typeof value === 'string' && value.trim() ? Number(value) : value;
  return Number.isInteger(count) ? Math.max(min, Math.min(count, max)) : defaultValue;
}

export function trainingOpponentSelection(keys, count) {
  if (!Array.isArray(keys)) return [];
  const distinct = new Set(keys.map(opponentKey));
  return [...distinct].map(key => opponentsByKey.get(key)).filter(Boolean).slice(0, trainingEnemyCount(count));
}

// 只为已指定的对手保留有效兵器；未指定或兵器无效时仍按默认轮换。
export function trainingOpponentWeapons(saved, keys) {
  const selected = new Set(Array.isArray(keys) ? keys.map(opponentKey) : []);
  return Object.fromEntries(Object.entries(opponentSettings(saved))
    .filter(([key, weapon]) => selected.has(key) && typeof weapon === 'string' && Object.hasOwn(NATIVE_WEAPON_MENU, weapon)));
}

// 皮肤依附于已指定的兵器：没有指定兵器、兵器无效或皮肤不属于该兵器时一律丢弃。
// 原版皮肤是默认值，不单独落盘。
export function trainingOpponentWeaponAppearances(saved, keys, weapons) {
  const selected = new Set(Array.isArray(keys) ? keys.map(opponentKey) : []);
  const chosen = opponentSettings(weapons);
  return Object.fromEntries(Object.entries(opponentSettings(saved))
    .filter(([key, appearance]) => {
      const weapon = chosen[key];
      return selected.has(key) && typeof appearance === 'string' && appearance !== 'original'
        && typeof weapon === 'string' && Object.hasOwn(NATIVE_WEAPON_MENU, weapon)
        && !!nativeWeaponAppearance(weapon, appearance);
    }));
}
