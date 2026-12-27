// One short, mono AudioBuffer per sword cue. NativeAudioPlayback still owns
// time, attenuation, stereo placement, interruption and the master volume.
import { nativeWaveId } from './native-audio.js';

const layer = (id, gain, rate, skip, hp, decay, lp = 0, delay = 0) =>
  ({ id, gain, rate, skip, hp, decay, lp, delay });
const mixes = {
  guard: [
    layer('w00grd01', 1.27, 1.04, .032, 770, .247),
    layer('w00grd02', .69, .801, .012, 320, .104),
    layer('w07grd02', .48, 1.196, .022, 79, .080, 1280, .002),
    layer('w08grd02', .65, .811, .075, 1500, .345, 8000, .033),
    layer('w00fir03', .20, .842, .044, 1210, .119, 0, .042)
  ],
  break: [
    layer('w00grd03', .92, .91, .013, 340, .172),
    layer('w04grd02', .74, 1.14, .037, 69, .147, 1650),
    layer('w00grd01', .75, 1.14, .023, 1480, .142, 0, .004),
    layer('w00hit01', .43, .99, .038, 168, .103, 3950, .015),
    layer('w11grd03', .46, 1.025, .035, 2000, .159, 0, .032)
  ],
  hit: [
    layer('w00hit01', .96, 1.045, .004, 124, .163),
    layer('w00grd01', .23, 1.03, .036, 790, .100),
    layer('w04hit03', .52, 1.06, .023, 80, .105, 1350)
  ],
  finish: [
    layer('w00hit02', 1.32, .91, .004, 94, .232),
    layer('w00grd01', .27, .87, .036, 655, .123, 0, .001),
    layer('w04hit03', .98, .965, .023, 58, .153, 1250),
    layer('w02hit02', .95, .90, 0, 49, .175, 500, .003)
  ],
  land: [
    layer('w04hit01', .89, 1.03, 0, 37, .325, 4100),
    layer('w04hit03', .73, .83, .024, 88, .141, 2600, .009),
    layer('mmrun', .53, .84, 0, 30, 0, 0, .048)
  ],
  pos262: [layer('w00fir01', .8, 1.07, 0, 95, 0)],
  pos263: [layer('w00fir01', .8, 1.015, 0, 95, 0), layer('w04fir01', .32, 1.13, 0, 62, .121, 1350)],
  pos264: [layer('w00fir02', 1.01, .92, 0, 95, 0)],
  step: [layer('mmrun', .55, .958, 0, 30, 0, 3100)]
};

// Absolute EF clocks include blend-in. Only air movement and footwork are
// scheduled by a swing. The hit detector alone triggers a contact sound.
const swingTimes = new Map([['pos262', .10], ['pos263', .461], ['pos264', .298]]);
export function swordSoundTrack(id, cues, files, { actor, swordImpact } = {}) {
  const pose = String(id).toLowerCase();
  const swing = actor?.weapon === 'sword' && !actor.weaponProfile && swingTimes.has(pose);
  if (!swordImpact && !swing) return { cues, files };
  const synthetic = new Map();
  const add = (key, time) => {
    const name = '@sword-' + key;
    synthetic.set(name, { id: name, swordMix: key, files });
    return { name, time };
  };
  let track;
  if (swordImpact === 'fall' || swing) {
    // Real floor contact replaces both the scripted thud and late body slide.
    track = cues.filter(c => nativeWaveId(c.name) === 'mmrun' && (swing || c.time < .1))
      .map(c => ({ ...c, ...add('step', c.time) }));
    if (swing) track.push(add(pose, swingTimes.get(pose)));
  } else if (Object.hasOwn(mixes, swordImpact)) {
    track = [add(swordImpact, 0)];
  } else return { cues, files };
  return { cues: track, files: { get: name => synthetic.get(name) || files?.get(name) } };
}

function render(audio, layers) {
  const hz = audio.sampleRate;
  const length = Math.ceil(hz * Math.max(...layers.map(({ buffer, skip, rate, delay }) =>
    delay + (buffer.duration - skip) / rate)));
  const result = audio.createBuffer(1, length, hz);
  const out = result.getChannelData(0);
  for (const { buffer, rate, skip, delay, gain, hp, lp, decay } of layers) {
    const src = buffer.getChannelData(0);
    const offset = Math.round(delay * hz), start = skip * buffer.sampleRate;
    const step = rate * buffer.sampleRate / hz;
    const count = Math.min(length - offset, Math.floor((src.length - 1 - start) / step));
    const high = Math.exp(-2 * Math.PI * hp / hz);
    const low = lp ? Math.exp(-2 * Math.PI * lp / hz) : 0;
    const fade = decay ? Math.exp(-1 / (hz * decay)) : 1;
    // One-pole highpass removes the DC offset of the old 8-bit WAVs.
    // A two-pole lowpass keeps the weight layers below the blade transients.
    let last = 0, h = 0, l1 = 0, l2 = 0, amp = gain;
    for (let n = 0; n < count; n++) {
      const at = start + n * step, i = Math.floor(at);
      const x = src[i] + (at - i) * (src[i + 1] - src[i]);
      h = high * h + .5 * (1 + high) * (x - last);
      last = x;
      l1 = low * l1 + (1 - low) * h;
      l2 = low * l2 + (1 - low) * l1;
      out[offset + n] += l2 * amp * Math.min(1, n / (.00045 * hz), (count - n) / (.009 * hz));
      amp *= fade;
    }
  }
  return result;
}

const buffers = new WeakMap();
export function loadSwordBuffer(audio, file, load) {
  if (!file.swordMix) return load(file);
  let cache = buffers.get(audio);
  if (!cache) buffers.set(audio, cache = new Map());
  const key = file.swordMix;
  if (cache.has(key)) return cache.get(key);
  const layers = mixes[key];
  const fallback = file.files?.get(layers[0].id);
  if (!audio.createBuffer) return load(fallback);
  const pending = Promise.all(layers.map(async part => ({
    ...part, buffer: await load(file.files.get(part.id))
  }))).then(parts => render(audio, parts)).catch(error => {
    cache.delete(key);
    if (!fallback) throw error;
    return load(fallback);
  });
  cache.set(key, pending);
  return pending;
}
