import { FEATURED_APPEARANCES } from './character-appearances.js';
import { NATIVE_APPEARANCES, NATIVE_CHARACTERS, resolveCharacterAppearance } from './character-catalog.js';

export const TRAINING_ENEMY_COUNT = Object.freeze({ min: 0, max: 6, defaultValue: 2 });
// 默认战场：四方阵的太极盘材质变体（sn06bg），清单加载后由 app.js 覆盖展示文案。
export const DEFAULT_TRAINING_MAP = 'sn06bg';
export const DEFAULT_TRAINING_DIFFICULTY = 'hard';
export const TRAINING_RAGE_DEFAULT_VERSION = 1;

// Older releases saved the former false default without an explicit choice.
// Apply the new default once, then respect the player's saved switch setting.
export function trainingInfiniteRagePreference(saved) {
  return saved?.trainingRageDefault === TRAINING_RAGE_DEFAULT_VERSION && typeof saved.infiniteRage === 'boolean'
    ? saved.infiniteRage : true;
}

export const TRAINING_OPPONENTS = Object.freeze({
  featured: Object.freeze(FEATURED_APPEARANCES.filter(id => !NATIVE_APPEARANCES[id].trial).map(id =>
    Object.freeze({ key: id, character: NATIVE_APPEARANCES[id].characterId, characterAppearance: id }))),
  original: Object.freeze(NATIVE_CHARACTERS.map(({ id }) =>
    Object.freeze({ key: `original:${id}`, character: id, characterAppearance: 'original' })))
});
const opponentsByKey = new Map([...TRAINING_OPPONENTS.featured, ...TRAINING_OPPONENTS.original].map(option => [option.key, option]));

export function trainingEnemyCount(value) {
  const { min, max, defaultValue } = TRAINING_ENEMY_COUNT;
  const count = typeof value === 'string' && value.trim() ? Number(value) : value;
  return Number.isInteger(count) ? Math.max(min, Math.min(count, max)) : defaultValue;
}

export function trainingOpponentSelection(keys, count) {
  if (!Array.isArray(keys)) return [];
  const distinct = new Set(keys.map(resolveCharacterAppearance));
  return [...distinct].map(key => opponentsByKey.get(key)).filter(Boolean).slice(0, trainingEnemyCount(count));
}
