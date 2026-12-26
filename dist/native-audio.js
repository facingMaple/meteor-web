// Ordered PonEF audio events. Repeated WAVs are distinct authored events.
export function nativeWaveId(name) {
  return String(name || '').replace(/\\/g, '/').split('/').at(-1).replace(/\.wav$/i, '').toLowerCase();
}

// 宿仇4 Pos103–106: only the body impact belongs on this track. The
// attacking weapon's BL/GD cue is scheduled independently on contact.
const fallImpactTimes = new Map([['pos103', .27], ['pos104', .27], ['pos105', .27], ['pos106', .273333340883255]]);

export function nativeSoundCues(definition, graph, all = true) {
  if (!all) {
    const name = definition?.soundReferences?.find(name => /fir/i.test(name)) || definition?.soundReferences?.[0];
    return name ? [{ name, time: 0 }] : [];
  }
  // The definition manifest includes pure-audio effects omitted by the visual
  // atlas. An empty cue list is also authoritative (no AUDIO nodes).
  if (Array.isArray(definition?.soundCues)) {
    const time = fallImpactTimes.get(definition.id?.toLowerCase());
    if (time !== undefined) {
      const impact = definition.soundCues.find(cue => nativeWaveId(cue.name) === 'w04hit01');
      if (impact) return [{ ...impact, time }];
    }
    return definition.soundCues;
  }
  const nodes = graph?.nodes.filter(node => node.type === 'AUDIO');
  if (nodes?.length && nodes.every(node => node.sound && Number.isFinite(node.keys?.[0]?.[0])))
    return nodes.map(node => ({ name: node.sound, time: node.keys[0][0], end: node.keys.at(-1)[0], loop: node.soundLoop === true }));
  // Compatibility with older metadata. Never let an incomplete visual graph
  // turn a known sound into silence. New imports always use timed cues above.
  return (definition?.soundReferences || []).map(name => ({ name, time: 0 }));
}

// 00496806 sets 100/400 native units. 0052a010 uses camera distance
// (0048ab89), inverse rolloff and a hard cutoff. Stereo pan is a Web adapter.
export function nativeSoundMix(listener, origin, cameraMatrix) {
  const near = 100 * .08, far = 400 * .08;
  const x = origin.x - listener.x, y = origin.y - listener.y, z = origin.z - listener.z;
  const distance = Math.hypot(x, y, z);
  const gain = distance <= near ? 1 : distance >= far ? 0 : near / distance;
  const right = x * (cameraMatrix?.[0] ?? 1) + z * (cameraMatrix?.[2] ?? 0);
  const pan = .8 * right / Math.max(near, distance);
  return { gain, pan };
}

export class NativeAudioPlayback {
  constructor({ audio, destination, loadBuffer, canPlay, mixAt }) {
    Object.assign(this, { audio, destination, loadBuffer, canPlay, mixAt });
    this.groups = new Set();
  }
  _spatialize(group) {
    const origin = group.position ?? group.actor?.root?.position;
    if (!origin || !this.mixAt || !this.audio.createGain) return;
    const mix = this.mixAt(origin);
    if (!mix) return;
    if (!group.gain) {
      group.gain = this.audio.createGain();
      group.panner = this.audio.createStereoPanner?.();
      group.gain.connect(group.panner || this.destination);
      group.panner?.connect(this.destination);
    }
    // All cues of one EF share a bus, including delayed strikes and loops.
    // Set the first sample immediately so distant hits never start at full gain.
    const update = (param, value, previous) => {
      if (value === previous) return;
      if (previous == null || !param.setTargetAtTime) param.value = value;
      else param.setTargetAtTime(value, this.audio.currentTime, .035);
    };
    update(group.gain.gain, mix.gain, group.mix?.gain);
    if (group.panner) update(group.panner.pan, mix.pan, group.mix?.pan);
    group.mix = mix;
  }
  updateSpatial() {
    for (const group of this.groups) if (group.gain) this._spatialize(group);
  }
  _release(group) {
    group.gain?.disconnect();
    group.panner?.disconnect();
    this.groups.delete(group);
  }
  async play(cues, files, { age = 0, actor = null, position = null } = {}) {
    // Contact vectors may be reused immediately after play(). Freeze those
    // coordinates before async decode, but follow a moving actor for poses.
    const point = position && { x: position.x, y: position.y, z: position.z };
    const group = { actor, position: point, cancelled: false, pending: true, sources: new Set() };
    this.groups.add(group);
    const startedAt = this.audio.currentTime - Math.max(0, Number.isFinite(age) ? age : 0);
    const release = () => {
      if (!group.pending && !group.sources.size && !group.cancelled) this._release(group);
    };
    await Promise.all(cues.map(async cue => {
      const file = files?.get(nativeWaveId(cue.name));
      if (!file || !Number.isFinite(cue.time) || cue.time < 0) return;
      try {
        const buffer = await this.loadBuffer(file);
        if (group.cancelled || !this.canPlay() || actor?.disposed || actor?.scriptRemoved) return;
        const now = this.audio.currentTime, at = startedAt + cue.time, offset = Math.max(0, now - at);
        const end = Number.isFinite(cue.end) ? startedAt + cue.end : Infinity;
        const loop = cue.loop === true;
        // 0058a4d0 reads the original loop word;0058a380 starts once in
        // the key interval and stops at its end. A late loop resumes at its
        // cyclic offset, even when several WAV lengths have already elapsed.
        if (!(buffer.duration > 0) || (loop && !Number.isFinite(end)) || end <= now || end <= at || (!loop && offset >= buffer.duration)) return;
        const source = this.audio.createBufferSource();
        source.buffer = buffer;
        source.loop = loop;
        if (loop) { source.loopStart = 0; source.loopEnd = buffer.duration; }
        if (!group.gain) this._spatialize(group);
        source.connect(group.gain || this.destination);
        group.sources.add(source);
        source.onended = () => { source.disconnect(); group.sources.delete(source); release(); };
        source.start(Math.max(now, at), loop ? offset % buffer.duration : offset);
        if (Number.isFinite(end)) source.stop(end);
      } catch (error) {
        if (!group.cancelled) console.warn('Original sound could not be played:', file.id, error);
      }
    }));
    group.pending = false;
    release();
  }
  stop(actor) {
    for (const group of this.groups) {
      if (actor !== undefined && group.actor !== actor) continue;
      group.cancelled = true; // Also invalidates loads still waiting for decode.
      for (const source of group.sources) {
        source.onended = null;
        try { source.stop(); } catch (_) {}
        source.disconnect();
      }
      group.sources.clear();
      this._release(group);
    }
  }
}
