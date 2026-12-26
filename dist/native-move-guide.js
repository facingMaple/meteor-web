import { AUTHORED_MOVES, getNativeMoves, NATIVE_WEAPON_FAMILIES } from './native-move-catalog.js';
import {styleMoves,isSuchouStyle,SUCHOU_STYLE_CATALOG} from './weapon-selections.js';
import { QIANKUN_MODE_NAMES } from './native-weapon-menu.js';
import { NATIVE_RECOVERY_INPUT_WINDOW as inputWindow } from './native-input.js';

const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const symbols = { up: '↑', down: '↓', left: '←', right: '→', attack: 'A' };
const labels = { '↑': '上', '↓': '下', '←': '左', '→': '右', A: '攻击' };
// Explain behavior to the player without exposing source pose IDs or file syntax.
const moveHelp = {
  'dart-209': '投射命中可用，附加持续效果待补。',
  'dart-210': '命中后约每3秒削减10气血，持续15秒；再次命中刷新时长。',
  'dart-201': '向四周散射，命中削减敌人20怒气。',
  'dart-551': '空中向四周散射，命中削减敌人20怒气。',
  'dart-203': '连续施展后自动收招；命中施加蛊毒，约每2秒削减10气血，持续60秒。',
  'dagger-370': '回踢会自动衔接。',
  'dagger-257': '后续的血祭会自动衔接。',
  'dagger-258': '也可由豫让三伏自动衔接。',
  'dagger-259': '沿冲锋路径的狭窄区域命中，触发原受击动作，再自动收招。',
  'dagger-343': '向后刺击，再接推开动作；两段可独立命中。',
  'dagger-559': '近身攻击可用，远端破空弹效果待补。',
  'sword-277': '连续多次突刺，可多段命中。',
  'sword-560': '剑刃与两道剑气可独立命中。赤金剑气射程17米，冰青剑气射程18米。',
  'sword-368': '剑气可远程命中，后段两道剑光与剑气盒各自结算；后续招式自动衔接；起手命中削减10怒气。',
  'sword-265': '下插后自动衔接刺击。',
  'spear-562': '后续招式自动衔接。',
  'spear-293': '气罩旋风持续扫倒贴身的敌人，收招接冲击波。',
  'blade-374': '旋身后自动收斩。',
  'blade-572': '旋身后自动收斩。',
  'dual-244': '连续施展后自动收招，起手命中削减10怒气。',
  'blade-310': '整套连斩自动连续施展。'
};

// Practice sequences verified against the player's ACT routes. These are
// examples, not macros, and don't guarantee that every strike will connect.
const practiceRoutes = {
  sword: [262, 263, 269, 270, 267, 268, 264],
  spear: [279, 280, 284, 285, 286, 280, 281],
  blade: [295, 296, 297, 295, 296, 299],
  hammer: [315, 316, 317, 315, 319],
  dual: [230, 231, 237, 238, 230, 231, 232],
  dagger: [248, 249, 250, 251, 255, 343],
  qiankun: [432, 433, 434, 432, 438, 439],
  knuckle: [407, 408, 409, 411, 414, 417],
  ninja: [461, 462, 463, 464, 466, 467],
  dart: [200, 209, 210, 200],
  musket: [206, 208, 207],
  wheel: [218, 220, 222, 218]
};

function practiceHTML(weapon, moves) {
  const route = practiceRoutes[weapon];
  if (!route) return '';
  // Display just the next input. The catalog's "AA" includes the prior A.
  const steps = route.map(id => moves.find(move => move.poseId === id));
  const keys = steps.map(move => `<kbd>${move.input.map(key => symbols[key]).join('')}</kbd>`).join(' › ');
  const names = steps.map(move => escapeText(move.name)).join(' · ');
  const [hint, english] = weapon === 'wheel'
    ? ['等飞轮回到手中，再接下一招。', 'Wait for the wheel to return before each throw.']
    : weapon === 'musket'
      ? ['先按攻击举枪瞄准。第二枪需要 20 点怒气。', 'Press Attack to aim first. The second shot requires 20 Rage.']
      : [`跟着出招节奏逐段输入。换招前 ${inputWindow} 秒内，可以提前输入下一招。`,
        `Time each input with the previous strike. You can enter the next command up to ${inputWindow} s before the move changes.`];
  const finisher = weapon === 'knuckle'
    ? '<p data-en="At 100 Rage, follow the second punch with ←→↓A to unleash Tiger King’s Fury.">满 100 怒气时，第二拳「擘虎须」后接 ←→↓A 施展「虎王虐袭杀」。</p>'
    : '';
  return `<div class="combo-legend"><p><strong data-en="9.07 · Practice combo">9.07 · 连招练习</strong>　${keys}</p><p>${names}</p><p data-en="${english}">${hint}</p>${finisher}</div>`;
}

function commandHTML(move) {
  const text = move.command || move.input.map(key => symbols[key] || key).join('');
  const label = [...text].map(char => labels[char] || char).join(' ');
  return `<span class="combo-command" aria-label="${escapeText(label)}"><span aria-hidden="true">${[...text].map(char => labels[char] ? `<kbd>${char}</kbd>` : escapeText(char)).join('')}</span></span>`;
}

function moveHTML(move, moves) {
  const previousNames = (move.continuationOf || []).map(id => moves.find(previous => previous.poseId === id)?.name).filter(Boolean);
  const help = [move.weaponMode ? `${QIANKUN_MODE_NAMES[move.weaponMode]}下施展。` : '', previousNames.length ? `衔接「${previousNames.join('」或「')}」。` : '', move.help || moveHelp[move.id], move.pending].filter(Boolean).join(' ');
  return `<li data-move-id="${escapeText(move.id)}"${move.pending ? ' class="combo-pending"' : ''}><div class="combo-move-title"><strong>${escapeText(move.name)}</strong>${move.rage ? `<span class="combo-rage">怒气 ${move.rage}${move.ragePercent?'%':''}</span>` : ''}${move.pending ? '<span class="combo-status">暂不可用</span>' : ''}</div>${commandHTML(move)}${help ? `<p>${escapeText(help)}</p>` : ''}</li>`;
}

export function renderNativeMoveGuide(weapon) {
  const family = isSuchouStyle(weapon) ? {name:SUCHOU_STYLE_CATALOG[weapon]?.name||'双剑'} : NATIVE_WEAPON_FAMILIES.find(family => family.id === weapon && family.available);
  if (!family) throw new Error(`No move guide for ${weapon}`);
  const moves = isSuchouStyle(weapon) ? styleMoves(weapon,getNativeMoves('dual')) : [...getNativeMoves(weapon), ...AUTHORED_MOVES.filter(move => move.weapon === weapon)], available = moves.filter(move => !move.pending).length;
  const groups = [
    ['ground', '地面招式', '按顺序连续输入', moves.filter(move => move.stance === 'ground' && !move.rage)],
    ['air', '空中招式', '先跃起，再输入', moves.filter(move => move.stance === 'air' && !move.rage)],
    ['rage', '怒气招式', '怒气满足条件后施展', moves.filter(move => move.rage > 0)]
  ];
  const count = `${moves.length} 项指令${available < moves.length ? ` · ${available} 项可用` : ''}`;
  return `<div class="combo-weapon-heading"><h3 id="guide-weapon-heading">${escapeText(family.name)}招式</h3><span>${count}</span></div>${practiceHTML(weapon, moves)}${groups.filter(([, , , entries]) => entries.length).map(([id, title, hint, entries]) => `<section class="combo-group" aria-labelledby="combo-group-${id}"><h4 id="combo-group-${id}">${title}<span>${hint}</span></h4><ul class="combo-move-list">${entries.map(move => moveHTML(move, moves)).join('')}</ul></section>`).join('')}`;
}
