// Original synthesised soundtrack. Ten tunes, all played live by Web Audio; silent until sound is switched on.
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = s => NOTE[s[0]] + (s[1] === 'b' ? -1 : s[1] === '#' ? 1 : 0) + 12 * (+s.slice(-1) + 1);
// A bar has 16 steps. Melody: "step:note:length". Chord: bass note, then the voicing.
const line = s => s.trim().split(/\s+/).filter(x => x !== '-').map(x => { const [a, n, l] = x.split(':'); return [+a, midi(n), +l]; });
const chord = s => s.split(' ').map(midi);
const TRACKS = [
  { name: 'SUNNY INTERVALS', bpm: 92, swing: .16, comp: 'ep', lead: ['vibes', 'flute'], pad: .5,
    chords: ['D2 F3 A3 C4 E4', 'G1 F3 A3 B3 E4', 'C2 E3 G3 B3 D4', 'A1 G3 B3 C4 E4', 'F1 E3 G3 A3 C4', 'E2 D3 G3 B3 D4', 'D2 F3 A3 C4 E4', 'G1 F3 A3 C4 D4'],
    mel: ['0:A4:3 3:C5:3 6:E5:7', '0:D5:5 6:B4:7', '0:G4:3 3:B4:3 6:D5:5 12:E5:4', '0:E5:8 10:D5:2 12:A4:4', '0:A4:3 3:C5:3 6:G5:5 12:E5:4', '0:D5:6 8:B4:7', '0:F5:3 3:E5:3 6:C5:5 12:A4:4', '0:D5:12'],
    hits: [0, 6, 11], bass: [[0, 0, 5], [6, 7, 3], [10, 0, 2], [14, 7, 2]], kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  { name: 'MIDNIGHT DOPPLER', bpm: 70, swing: .1, comp: 'ep', lead: ['flute', 'vibes'], pad: 1,
    chords: ['F2 Ab3 C4 Eb4 G4', 'Db2 Ab3 C4 Eb4 F4', 'Ab1 G3 Bb3 C4 Eb4', 'Eb2 G3 Bb3 Db4 F4', 'Bb1 Ab3 C4 Db4 F4', 'C2 G3 Bb3 Eb4 F4', 'Db2 Ab3 C4 Eb4 F4', 'C2 Bb3 Db4 E4 G4'],
    mel: ['0:C5:6 8:G5:7', '0:F5:4 4:Eb5:4 8:C5:7', '2:Bb4:3 6:C5:3 10:Eb5:6', '0:F5:10 12:Eb5:4', '0:F5:6 8:Ab5:7', '0:Eb5:4 4:D5:2 6:C5:9', '2:Ab4:3 6:C5:3 10:Eb5:5', '0:E5:12'],
    hits: [0, 10], bass: [[0, 0, 9], [10, 7, 5]], kick: [0, 10], snare: [8], hat: [0, 4, 8, 12, 14] },
  { name: 'HIGH PRESSURE BOSSA', bpm: 126, swing: 0, comp: 'guitar', lead: ['flute', 'vibes'], pad: .35,
    chords: ['Eb2 G3 Bb3 D4 F4', 'C2 G3 Bb3 D4 Eb4', 'F2 Ab3 C4 Eb4 G4', 'Bb1 Ab3 C4 D4 G4', 'G2 F3 Bb3 D4 F4', 'C2 E3 Bb3 D4 A4', 'F2 Ab3 C4 Eb4 G4', 'Bb1 Ab3 C4 D4 F4'],
    mel: ['0:G5:6 6:F5:3 10:D5:5', '0:G5:4 6:D5:3 10:Bb4:6', '0:C5:3 4:Eb5:3 8:G5:7', '0:F5:6 6:D5:3 10:C5:5', '0:Bb4:3 4:D5:3 8:F5:7', '0:E5:6 6:D5:3 10:C5:5', '0:C5:4 4:Eb5:3 8:G5:3 12:C5:4', '0:D5:12'],
    hits: [0, 3, 6, 10, 13], bass: [[0, 0, 5], [6, 7, 2], [8, 7, 5], [14, 0, 2]], kick: [0, 6, 8, 14], rim: [0, 3, 6, 10, 13], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  { name: 'COLD FRONT 88', bpm: 104, swing: 0, comp: 'arp', lead: ['pulse', 'vibes'], pad: 1.1,
    chords: ['A1 A3 C4 E4 B4', 'F1 A3 C4 E4 G4', 'C2 G3 C4 E4 B4', 'G1 G3 B3 D4 A4', 'A1 A3 C4 E4 G4', 'F1 A3 C4 E4 G4', 'D2 A3 D4 F4 C5', 'E2 G#3 B3 D4 E4'],
    mel: ['0:E5:8 8:A5:4 12:G5:4', '0:C5:12', '0:G5:8 8:E5:4 12:D5:4', '0:B4:12', '0:C5:6 6:E5:2 8:G5:8', '0:A5:8 8:G5:4 12:E5:4', '0:F5:8 8:E5:4 12:D5:4', '0:E5:8 8:B4:6'],
    hits: [], bass: [[0, 0, 2], [2, 0, 2], [4, 0, 2], [6, 0, 2], [8, 0, 2], [10, 0, 2], [12, 0, 2], [14, 12, 2]], kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
  { name: 'SEA BREEZE', bpm: 84, swing: .2, comp: 'guitar', lead: ['vibes', 'flute'], pad: .6,
    chords: ['G1 F#3 A3 B3 D4', 'E2 G3 B3 D4 F#4', 'C2 E3 G3 B3 D4', 'D2 F#3 A3 C4 E4', 'B1 F#3 A3 D4 E4', 'E2 G#3 B3 D4 F#4', 'A1 G3 B3 C4 E4', 'D2 G3 A3 C4 E4'],
    mel: ['0:B4:3 3:D5:3 6:F#5:8', '2:E5:4 6:D5:3 10:B4:5', '0:G5:6 6:E5:3 10:D5:5', '0:C5:4 4:E5:4 8:A5:7', '0:F#5:6 6:E5:3 10:D5:5', '0:E5:3 3:F#5:3 6:G#5:8', '0:G5:4 4:E5:3 8:C5:7', '0:A4:12'],
    hits: [0, 4, 7, 12], bass: [[0, 0, 6], [7, 7, 2], [10, 12, 4]], kick: [0, 7, 8], rim: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  { name: 'JET STREAM', bpm: 118, swing: 0, comp: 'ep', lead: ['pulse', 'flute'], pad: .6,
    chords: ['E2 G3 B3 D4 F#4', 'A1 G3 B3 C#4 E4', 'E2 G3 B3 D4 F#4', 'A1 G3 C#4 E4 F#4', 'C2 G3 B3 D4 E4', 'D2 F#3 A3 C4 E4', 'G1 F#3 A3 B3 D4', 'B1 A3 D#4 F#4 A4'],
    mel: ['0:B4:2 2:D5:2 4:E5:4 10:G5:5', '0:F#5:3 3:E5:3 6:C#5:8', '0:B4:2 2:D5:2 4:E5:4 10:A5:5', '0:G5:3 3:F#5:3 6:E5:8', '0:G5:6 6:E5:2 8:B5:7', '0:A5:6 6:F#5:2 8:D5:7', '0:B5:4 4:A5:4 8:F#5:4 12:D5:4', '0:D#5:6 8:F#5:7'],
    hits: [0, 3, 8, 11], bass: [[0, 0, 2], [3, 0, 2], [6, 7, 2], [8, 12, 2], [11, 7, 2], [14, 10, 2]], kick: [0, 3, 8, 11], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14, 15] },
  { name: 'FIRST SNOWFALL', bpm: 96, swing: 0, comp: 'arp', lead: ['vibes', 'flute'], pad: 1.2,
    chords: ['D2 F#3 A3 C#4 E4', 'B1 F#3 A3 D4 E4', 'G1 F#3 A3 B3 D4', 'A1 G3 A3 D4 E4', 'F#2 A3 C#4 E4 A4', 'B1 F#3 A3 C#4 D4', 'E2 G3 B3 D4 F#4', 'A1 G3 B3 C#4 E4'],
    mel: ['0:F#5:8 8:A5:7', '0:E5:4 4:D5:10', '4:B4:4 8:D5:4 12:F#5:4', '0:E5:14', '0:A5:8 8:C#6:7', '0:B5:4 4:A5:4 8:F#5:7', '0:G5:6 6:F#5:2 8:E5:4 12:D5:4', '0:C#5:6 8:E5:7'],
    hits: [], bass: [[0, 0, 8], [8, 7, 7]], kick: [0], rim: [8], hat: [4, 12] },
  { name: 'HEAT INDEX', bpm: 100, swing: .12, comp: 'ep', lead: ['flute', 'pulse'], pad: .4,
    chords: ['C2 Eb3 G3 Bb3 D4', 'F2 Eb3 A3 C4 D4', 'C2 Eb3 G3 Bb3 D4', 'F2 Eb3 G3 A3 C4', 'Ab1 G3 Bb3 C4 Eb4', 'G1 F3 Ab3 B3 Eb4', 'C2 Eb3 G3 Bb3 D4', 'G1 F3 B3 D4 Eb4'],
    mel: ['0:G4:2 3:Bb4:2 6:C5:4 12:Eb5:3', '0:D5:3 3:C5:3 6:A4:7', '0:G4:2 3:Bb4:2 6:C5:4 12:G5:3', '0:F5:3 3:Eb5:3 6:C5:8', '0:Eb5:4 6:G5:3 10:Bb5:5', '0:Ab5:4 4:F5:3 8:D5:7', '0:Eb5:3 3:D5:3 6:C5:3 10:Bb4:5', '0:B4:6 8:D5:6'],
    hits: [2, 6, 11], bass: [[0, 0, 3], [3, 0, 1], [6, 10, 2], [8, 12, 2], [11, 7, 2], [14, 10, 2]], kick: [0, 6, 10], snare: [4, 12], hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] },
  { name: 'STATIONARY FRONT', bpm: 62, swing: .08, comp: 'ep', lead: ['vibes', 'flute'], pad: 1.1,
    chords: ['Bb1 A3 C4 D4 F4', 'G2 F3 Bb3 D4 A4', 'Eb2 G3 Bb3 D4 F4', 'F2 G3 Bb3 C4 Eb4', 'D2 F3 A3 C4 E4', 'G1 F3 B3 D4 Eb4', 'C2 Eb3 G3 Bb3 D4', 'F2 Eb3 A3 C4 D4'],
    mel: ['0:D5:6 8:F5:7', '0:A5:4 4:G5:4 8:D5:7', '2:Bb4:3 6:D5:3 10:G5:6', '0:F5:4 4:Eb5:4 8:C5:7', '0:E5:4 4:F5:4 8:A5:7', '0:G5:6 6:Eb5:2 8:B4:7', '0:D5:4 4:C5:4 8:G4:7', '0:A4:12'],
    hits: [0, 6], bass: [[0, 0, 10], [11, 7, 4]], kick: [0, 9], rim: [4, 12], hat: [0, 4, 6, 8, 12, 14] },
  { name: 'SEVEN DAY SAMBA', bpm: 132, swing: 0, comp: 'guitar', lead: ['vibes', 'flute'], pad: .3,
    chords: ['A1 G#3 B3 C#4 E4', 'F#2 A#3 C#4 E4 G4', 'B1 A3 C#4 D4 F#4', 'E2 G#3 B3 D4 F#4', 'C#2 G#3 B3 E4 F#4', 'F#2 A#3 C#4 E4 G4', 'B1 A3 C#4 D4 F#4', 'E2 A3 B3 D4 F#4'],
    mel: ['0:E5:3 3:C#5:3 6:E5:2 10:G#5:5', '0:G5:4 4:E5:3 8:A#4:7', '0:D5:3 3:F#5:3 6:A5:8', '0:G#5:3 3:F#5:3 6:D5:8', '0:E5:3 4:G#5:3 8:B5:7', '0:A#5:4 4:G5:3 8:E5:7', '0:F#5:3 3:E5:3 6:D5:3 10:C#5:5', '0:B4:12'],
    hits: [0, 3, 6, 8, 11, 14], bass: [[0, 0, 3], [4, 7, 3], [8, 7, 3], [12, 0, 3]], kick: [0, 3, 4, 7, 8, 11, 12, 15], rim: [0, 3, 6, 9, 12, 14], hat: [2, 6, 10, 14] }
];
const LOOPS = 8;                        // 8-bar loops per tune before the next one comes on

class Synth {
  constructor(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = .8;
    const tape = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), comp = ctx.createDynamicsCompressor();
    tape.type = 'lowpass'; tape.frequency.value = 7200; low.type = 'highpass'; low.frequency.value = 38;   // a little old-broadcast bandwidth
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = .01; comp.release.value = .25;
    this.master.connect(low).connect(tape).connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate; this.noise = ctx.createBuffer(1, n, n); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const len = n * 1.8 | 0, ir = ctx.createBuffer(2, len, n);
    for (let ch = 0; ch < 2; ch++) { const q = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * .35; q[i] = lp * (1 - i / len) ** 3; } }
    this.room = ctx.createConvolver(); this.room.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .5; this.room.connect(wet).connect(this.master);
    this.newBus();
  }
  newBus() { this.bus = this.ctx.createGain(); this.send = this.ctx.createGain(); this.bus.connect(this.master); this.send.connect(this.room); }
  fade() { const b = this.bus, s = this.send, t = this.ctx.currentTime; for (const g of [b, s]) { g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .35); } setTimeout(() => { b.disconnect(); s.disconnect(); }, 500); this.newBus(); }
  // Every note is a little cluster of nodes. They must be unplugged when the note ends: otherwise finished notes stay in the graph, each one costs
  // processor time, and after a few minutes the sound breaks up and the tab can crash. out() opens a note; keep() and source() add to it.
  keep(node) { this.note.nodes.push(node); return node; }
  source(node) { const note = this.note; note.live++; node.onended = () => { if (!--note.live) { note.nodes.forEach(x => x.disconnect()); note.nodes.length = 0; } }; return this.keep(node); }
  out(t, pan, wet) { this.note = { nodes: [], live: 0 }; const g = this.keep(this.ctx.createGain()), p = this.keep(this.ctx.createStereoPanner()), w = this.keep(this.ctx.createGain()); g.gain.setValueAtTime(0, t); p.pan.value = pan; w.gain.value = wet; g.connect(p); p.connect(this.bus); p.connect(w).connect(this.send); return g; }
  osc(type, f, t, end, to, det = 0) { const o = this.source(this.ctx.createOscillator()); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  gain(v, to) { const g = this.keep(this.ctx.createGain()); g.gain.value = v; g.connect(to); return g; }
  filt(type, f, to, q = .7) { const b = this.keep(this.ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }
  play(inst, m, t, d, v, pan = 0) {
    const f = 440 * 2 ** ((m - 69) / 12);
    if (inst === 'ep' || inst === 'vibes' || inst === 'guitar') {                    // struck / plucked: two-operator FM
      const [ratio, index, bite, ring] = { ep: [1, 1.5, .5, 1.6], vibes: [4, .7, .12, 1.7], guitar: [2, 1.3, .07, .5] }[inst];
      const g = this.out(t, pan, inst === 'guitar' ? .25 : .45), end = t + Math.max(d, .15) + (inst === 'vibes' ? .8 : .25);
      g.gain.linearRampToValueAtTime(v, t + .006); g.gain.setTargetAtTime(v * .001, t + .01, ring / 3); g.gain.setTargetAtTime(0, end - .2, .05);
      const o = this.osc('sine', f, t, end + .1, g), mg = this.keep(this.ctx.createGain());
      mg.gain.setValueAtTime(f * index * (.6 + v * 3), t); mg.gain.setTargetAtTime(f * index * .12, t, bite); mg.connect(o.frequency); this.osc('sine', f * ratio, t, end + .1, mg);
    } else if (inst === 'flute' || inst === 'pulse') {                               // sustained leads with late vibrato
      const g = this.out(t, pan, .5), end = t + d, lp = this.filt('lowpass', inst === 'flute' ? 1500 + f : 2400, g);
      g.gain.linearRampToValueAtTime(v, t + (inst === 'flute' ? .06 : .02)); g.gain.setTargetAtTime(v * .7, t + .1, .3); g.gain.setTargetAtTime(0, end - .04, .06);
      const o = this.osc(inst === 'flute' ? 'triangle' : 'square', f, t, end + .4, inst === 'flute' ? lp : this.gain(.45, lp)), vib = this.keep(this.ctx.createGain());
      vib.gain.setValueAtTime(0, t); vib.gain.linearRampToValueAtTime(f * .006, t + .45); vib.connect(o.frequency); this.osc('sine', 5.2, t, end + .4, vib);
    } else if (inst === 'pad') {
      const g = this.out(t, pan, .6), lp = this.filt('lowpass', 900, g);
      g.gain.linearRampToValueAtTime(v, t + d * .35); g.gain.linearRampToValueAtTime(v * .8, t + d * .9); g.gain.linearRampToValueAtTime(0, t + d + .5);
      for (const det of [-8, 7]) this.osc('sawtooth', f, t, t + d + .55, lp, det);
    } else if (inst === 'bass') {
      const g = this.out(t, 0, .04), lp = this.filt('lowpass', 620, g);
      g.gain.linearRampToValueAtTime(v, t + .012); g.gain.setTargetAtTime(v * .55, t + .03, .25); g.gain.setTargetAtTime(0, t + d - .03, .025);
      this.osc('triangle', f, t, t + d + .2, lp); this.osc('sawtooth', f, t, t + d + .2, this.gain(.25, lp));
    }
  }
  drum(kind, t, v) {
    const g = this.out(t, kind === 'hat' ? .25 : kind === 'rim' ? -.3 : 0, kind === 'kick' ? .03 : .2);
    if (kind === 'kick') { g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + .02, .07); const o = this.osc('sine', 110, t, t + .5, g); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(46, t + .07); return; }
    const [f, q, dec] = { snare: [1900, .6, .055], hat: [8200, .9, .02], rim: [2300, 7, .016] }[kind];
    g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + .003, dec);
    const s = this.source(this.ctx.createBufferSource()); s.buffer = this.noise; s.connect(this.filt('bandpass', f, g, q)); s.start(t, Math.random() * .5, .4);
  }
  // one 16th-note step of a tune; returns nothing, just schedules
  step(tr, n, t) {
    const e = 15 / tr.bpm, s = n % 16, bar = Math.floor(n / 16) % 8, loop = Math.floor(n / 128), form = loop % 4, ch = chord(tr.chords[bar]);
    if (s % 2 === 1 || s % 4 === 2) t += (s % 4 === 2 ? e * tr.swing * 2 : 0);
    const hum = () => 1 + (Math.random() - .5) * .22, up = ch.slice(1), intro = loop === 0 && bar < 2, last = loop === LOOPS - 1 && bar === 7;
    if (s === 0 && tr.pad) up.forEach((m, i) => this.play('pad', m, t, e * 16, .02 * tr.pad, i % 2 ? .5 : -.5));
    if (tr.comp === 'arp') { const seq = [0, 1, 2, 3, 2, 1, 2, 3]; if (!last) this.play('pulse', up[seq[s % 8]] + (s >= 8 && form === 2 ? 12 : 0), t, e * .8, .034 * hum(), s % 2 ? .45 : -.45); }
    else if (tr.hits.includes(s) && !(last && s)) up.forEach((m, i) => this.play(tr.comp, m, t + i * .009, e * (s ? 3 : 5), (s ? .055 : .07) * hum(), i * .16 - .24));
    if (!last || s === 0) for (const [at, iv, len] of tr.bass) if (at === s) this.play('bass', ch[0] + iv + (ch[0] < 33 ? 12 : 0), t, e * len * .92, .27 * hum());
    if (!intro && !last) {
      if (tr.kick.includes(s)) this.drum('kick', t, .36 * hum());
      if (tr.snare?.includes(s)) this.drum('snare', t, .15 * hum());
      if (tr.rim?.includes(s)) this.drum('rim', t, .3 * hum());
      if (tr.hat.includes(s)) this.drum('hat', t, (s % 4 ? .05 : .085) * hum());
      if (bar === 7 && s > 12 && tr.snare) this.drum('snare', t, .05 + (s - 12) * .025);
    }
    // form: tune, tune on second instrument, improvised solo on chord tones, breather
    if (form < 2) { for (const [at, m, len] of line(tr.mel[bar])) if (at === s) this.play(tr.lead[form], m, t, e * len, (tr.lead[form] === 'vibes' ? .15 : .11) * hum(), .12); }
    else if (form === 2 && s % 2 === 0 && Math.random() < (s % 4 ? .38 : .55)) {
      const pool = up.flatMap(m => [m + 12, m + 24]).filter(m => m > 66 && m < 87).sort((a, b) => a - b), prev = this.solo ?? 74;
      const near = pool.sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev)).slice(0, 4), m = near[Math.random() * near.length | 0]; this.solo = m;
      this.play('vibes', m, t, e * (Math.random() < .3 ? 6 : 3), .12 * hum(), .2);
    }
  }
}

const audio = {
  on: false, idx: store.get('track', 0) % TRACKS.length, n: 0, next: 0, since: -1e9,
  get track() { return TRACKS[this.idx]; },
  ready() {                              // the sound system, made on first use. js/voice.js uses it too
    if (!this.syn) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(); this.syn = new Synth(ctx);
      ctx.onstatechange = () => { if (ctx.state === 'running') this.since = performance.now(); tellPage(); };   // show "now playing" once it can be heard
    }
    return this.syn.ctx;
  },
  start() {
    this.ready().resume(); this.on = true; this.cue();
    clearInterval(this.timer); this.timer = setInterval(() => this.fill(), 120);
  },
  cue() { this.n = 0; this.syn.solo = undefined; this.next = this.syn.ctx.currentTime + .25; this.since = performance.now(); store.set('track', this.idx); },
  toggle() { if (this.on) { this.on = false; clearInterval(this.timer); this.syn.fade(); } else this.start(); return this.on; },
  skip() { this.idx = (this.idx + 1) % TRACKS.length; if (this.on) { this.syn.fade(); this.cue(); } else this.start(); },
  fill() {
    const now = this.syn.ctx.currentTime;
    if (this.syn.ctx.state !== 'running') return;
    if (this.next < now) this.next = now + .05;
    while (this.next < now + 1.6) {                 // long look-ahead so hidden tabs, whose timers slow to 1 s, don't stutter
      this.syn.step(this.track, this.n++, this.next); this.next += 15 / this.track.bpm;
      if (this.n >= LOOPS * 128) { const at = this.next + 2.5; this.idx = (this.idx + 1) % TRACKS.length; this.cue(); this.next = at; this.since = performance.now() + (at - now) * 1000; onTrack(); break; }
    }
  },
  blip(f = 880) { if (this.on) this.syn.play('pulse', 69 + 12 * Math.log2(f / 440), this.syn.ctx.currentTime, .07, .06); }
};
