// 单剑的出招声。毫秒数从动作的 EF 时钟起算，已扣除各段破风声到峰值的时间。
// 命中和格挡由实际接触触发，空挥、连招和联机补帧都走同一条播放路径。
const casts = {
  260: [[65, 'cut']],
  261: [[55, 'slash']],
  262: [[155, 'cut']],       // 乱草
  263: [[460, 'slash']],     // 巧篆
  264: [[265, 'sweep']],     // 重隶
  265: [[0, 'air']],         // 刻铭起跳，接 342
  342: [[0, 'thrust']],
  266: [[195, 'sweep']],
  267: [[155, 'slash'], [425, 'sweep']],
  268: [[270, 'sweep']],
  269: [[555, 'air']],       // 脚跟落
  270: [[550, 'sweep']],
  271: [[655, 'air']],       // 剑柄击
  272: [[265, 'sweep']],
  273: [[375, 'sweep']],
  274: [[375, 'air'], [760, 'air']],
  275: [[340, 'air'], [406, 'thrust']],
  276: [[750, 'slash'], [950, 'cut'], [1110, 'slash'], [1290, 'cut'], [1450, 'slash'], [1580, 'sweep']],
  277: [[570, 'thrust'], [705, 'thrust'], [895, 'thrust'], [1190, 'thrust'], [1550, 'thrust']],
  368: [[640, 'charge']],    // 凤凰羽起手与剑波分属两段动作
  369: [[0, 'wave']],
  560: [[45, 'focus'], [280, 'sweep'], [685, 'sweep']],
  561: [[0, 'focus'], [310, 'cut'], [540, 'slash'], [745, 'sweep']],
  691: [[40, 'charge'], [595, 'slash'], [1000, 'cut'], [1540, 'wave']]
};

// 只替换当前游戏实例的剑招定义。匕首、双刺等也借用 W00，不能覆盖共用的 WAV。
export function installSwordAudio(definitions, files) {
  function sound(key) {
    const id = 'sword-' + key;
    if (!files.has(id)) files.set(id, { id, url: new URL(`./assets/sfx/sword/${key}.wav`, import.meta.url).href });
    return id + '.wav';
  }
  for (const [pose, track] of Object.entries(casts)) {
    const id = 'pos' + pose;
    const soundCues = track.map(([ms, key]) => ({ name: sound(key), time: ms / 1000, loop: false }));
    definitions.set(id, { id, soundCues, soundReferences: soundCues.map(cue => cue.name) });
  }
  for (const [id, definition] of definitions) {
    if (!/^w00(bl|gd)\d{3}$/.test(id) || !definition.soundCues?.length) continue;
    const soundCues = definition.soundCues.map(cue => {
      const match = /^w00(hit|grd)0([123])\.wav$/i.exec(cue.name);
      if (!match) return cue;
      const key = match[1].toLowerCase() === 'hit' ? 'hit' : 'guard';
      return { ...cue, name: sound(key + match[2]) };
    });
    definitions.set(id, { ...definition, soundCues, soundReferences: soundCues.map(cue => cue.name) });
  }
}
