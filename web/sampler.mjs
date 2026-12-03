export function select(frames, policy, hz, motionThreshold) {
  if (!Number.isInteger(hz) || hz < 1 || hz > 20) throw new RangeError('Budget must be 1–20 Hz');
  if (policy === 'full') return frames.map((_f, i) => i).filter(i => frames[i][0] >= 0);
  if (policy === 'uniform') {
    const picked = new Set();
    const end = frames.at(-1)[0];
    let i = 0;
    for (let t = 0; t <= end; t += Math.round(1000 / hz)) {
      while (i + 1 < frames.length && Math.abs(frames[i+1][0] - t) < Math.abs(frames[i][0] - t)) i++;
      if (frames[i][0] >= 0) picked.add(i);
    }
    return [...picked];
  }
  if (policy !== 'motion') throw new Error('Unknown sampling policy');
  const first = frames.findIndex(([t]) => t >= 0);
  if (first < 0) return [];
  const bySecond = new Map();
  for (let i = first+1; i < frames.length; i++) {
    const [ms, , mad] = frames[i];
    if (ms < 0 || mad < motionThreshold) continue;
    const box = Math.floor(ms/1000);
    const current = bySecond.get(box) ?? [];
    current.push(i);
    bySecond.set(box, current);
  }
  const picks = [first];
  for (const current of bySecond.values()) {
    picks.push(...current.sort((a,b) => frames[b][2] - frames[a][2] || a-b).slice(0,hz));
  }
  return picks.sort((a,b) => a-b);
}

export function summarize(data, indexes) {
  const matches = [];
  let active;
  for (const i of indexes) {
    const [ms, fraction] = data.frames[i];
    if (fraction >= data.threshold) {
      if (!active || ms - active.at(-1) > 1250) {
        active = [];
        matches.push(active);
      }
      active.push(ms);
    } else {
      active = undefined;
    }
  }
  const used = new Set();
  const units = data.events?.map(({id, start_ms, end_ms}) => {
    const i = matches.findIndex((arr,i) => !used.has(i) && arr[0] <= end_ms && start_ms <= arr.at(-1));
    if (i < 0) return { id, hit: false, delay: null };
    used.add(i);
    return { id, hit: true, delay: (matches[i].find(t => t >= start_ms && t <= end_ms) ?? matches[i][0]) - start_ms };
  });
  return { decoded: data.frames.length, calls: indexes.length, hits: units?.filter(u => u.hit).length ?? null,
    total: units?.length ?? null, alarms: units ? matches.length - used.size : null,
    positiveBursts: matches.length, outcomes: units ?? [] };
}
