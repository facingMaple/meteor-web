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

export class NativeAudioPlayback {
  constructor({ audio, destination, loadBuffer, canPlay }) {
    Object.assign(this, { audio, destination, loadBuffer, canPlay });
    this.groups = new Set();
  }
  async play(cues, files, { age = 0, actor = null } = {}) {
    const group = { actor, cancelled: false, pending: true, sources: new Set() };
    this.groups.add(group);
    const startedAt = this.audio.currentTime - Math.max(0, Number.isFinite(age) ? age : 0);
    const release = () => {
      if (!group.pending && !group.sources.size) this.groups.delete(group);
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
        source.connect(this.destination);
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
      this.groups.delete(group);
    }
  }
}
