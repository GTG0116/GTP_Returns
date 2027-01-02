// Experimental: a robot announcer and the alert tone.
// Speech is made by meSpeak (eSpeak, GNU GPL, loaded from jsDelivr the first time the voice is needed, about 1 MB), then crunched to sound like an old speech chip.
// Until someone presses the voice button it follows the music: music on = voice on, so a silent channel stays silent.
const SPEECH = { url: 'https://cdn.jsdelivr.net/npm/mespeak@2.0.2/', files: [
  ['src/index.js', 'sha384-JY9gVc8Cv/SNB+26cVOLgSnNzrNZVG7gmuNt7gNvGD7BP74sLgoAAg+cBbNUZCWw'],
  ['src/ESpeak.js', 'sha384-ytsIDtyOhMAfUHhEi/dD9cD6wDDc429GHqM9kAQMwDCKh2udPhGbAY+H3pps0gtc'],
  ['src/mespeak_config.json', 'sha384-DeuHx8FJE7jsc2dd93NEZ1TnypwpVOLgjIoRTrdGGb4bWJTokOqs5+BQhnccQvZ5'],
  ['voices/en/en-us.json', 'sha384-qdHdC/nNPBsxKGRH6leE6oWie2rXBl+oNUd8D+gf6VW5Q34ICL99s5eWYozcrAAp']] };
// What to say when a screen comes on. Screens that aren't listed stay quiet; the alerts screen is handled in watch().
const LINES = { now: 'Now, your current conditions.', nearby: 'Here is your nearby current conditions.', forecast: 'Now, your local National Weather Service forecast.', regional: 'Now, your local radar.' };

// runs in a worker, so the picture doesn't stutter while speech is being made
function speechWorker() {
  let me;
  const load = (code, need) => { const m = { exports: {} }; new Function('module', 'exports', 'require', code)(m, m.exports, () => need); return m.exports; };
  onmessage = e => {
    const d = e.data;
    try {
      if (d.files) {
        const [index, engine, config, voice] = d.files;
        me = load(index + '\nmodule.exports.config = setConfigData; module.exports.voice = setVoiceData;', load(engine));
        me.config(JSON.parse(config)); me.voice(JSON.parse(voice)); me.setDefaultVoice('en/en-us');
        return postMessage({ ready: true });
      }
      const wav = me.speak(d.text, { rawdata: 'arraybuffer', speed: 145, pitch: 32, wordgap: 2, amplitude: 100 });
      postMessage({ id: d.id, wav }, [wav]);
    } catch (err) { postMessage({ id: d.id, error: String(err) }); }
  };
}
const speech = {
  jobs: new Map(), n: 0, p: null,
  load() {
    return this.p ??= (async () => {
      const files = await Promise.all(SPEECH.files.map(async ([f, integrity]) => { const r = await fetch(SPEECH.url + f, { integrity, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('speech ' + r.status); return r.text(); }));
      const w = new Worker(URL.createObjectURL(new Blob([`(${speechWorker})()`], { type: 'text/javascript' })));
      await new Promise((yes, no) => {
        w.onerror = no;
        w.onmessage = ({ data: d }) => {
          if (d.ready) return yes();
          const job = this.jobs.get(d.id); if (!job) return no(new Error(d.error));
          this.jobs.delete(d.id); d.error ? job.no(new Error(d.error)) : job.yes(d.wav);
        };
        w.postMessage({ files });
      });
      return w;
    })().catch(e => { console.warn('voice', e); this.p = null; throw e; });
  },
  async wav(text) { const w = await this.load(); return new Promise((yes, no) => { const id = ++this.n; this.jobs.set(id, { yes, no }); w.postMessage({ id, text }); }); }
};

const spokenTime = ms => {                    // "Tuesday at 1 ay em": the engine reads "AM" as a word otherwise
  const today = dayKey(ms) === dayKey(Date.now()), [hm, half] = fTime(ms).split(' '), [h, m] = hm.split(':');
  const clock = h === '12' && m === '00' ? (half === 'AM' ? 'midnight' : 'noon') : `${h}${m === '00' ? '' : +m < 10 ? ' oh ' + +m : ' ' + m} ${half === 'AM' ? 'ay em' : 'pee em'}`;
  return today ? `${clock} today` : `${fmt(ms, { weekday: 'long' })} at ${clock}`;
};
const effect = a => (a.start > Date.now() ? `in effect from ${spokenTime(a.start)}, until ` : 'in effect until ') + spokenTime(a.end) + '.';

const spokenTitle = a => titleOf(a).replace(/^PDS/, 'Particularly dangerous situation').replace(/^EDS/, 'Extremely dangerous situation');

const voice = {
  pref: store.get('voice', null), resting: false, q: [], gen: 0, busy: false, urgent: false, visit: 0, said: -1, toned: false, told: new Set(),
  get on() { return !this.resting && (this.pref ?? audio.on); },
  get audible() { return this.on && audio.syn?.ctx.state === 'running'; },
  toggle() {
    this.pref = !(this.pref ?? audio.on); store.set('voice', this.pref);
    if (this.pref) { this.said = -1; audio.ready().resume(); speech.load().catch(() => { }); } else this.hush();
    return this.pref;
  },
  hush() { this.gen++; this.q = []; this.busy = this.urgent = false; try { this.src?.stop(); } catch { } this.src = null; window.speechSynthesis?.cancel(); this.duck(false); },
  duck(down) { const s = audio.syn; if (s) s.bus.gain.setTargetAtTime(down ? .28 : 1, s.ctx.currentTime, .12), s.send.gain.setTargetAtTime(down ? .28 : 1, s.ctx.currentTime, .12); },   // music dips under the voice
  say(text, tone) {
    const wav = text && speech.wav(text); if (wav) wav.catch(() => { });
    this.q.push({ text, tone, wav }); if (!this.busy) this.run();
  },
  async run() {
    const gen = this.gen, stale = () => gen !== this.gen; this.busy = true; this.duck(true);
    while (this.q.length && !stale()) {
      const { text, tone, wav } = this.q.shift();
      if (tone) await this.tone();
      if (stale()) return;
      if (!text) continue;
      const data = await Promise.race([wav, new Promise(r => setTimeout(r, 15000))]).catch(() => null);
      if (stale()) return;
      await (data ? this.play(data) : this.backup(text));
    }
    if (!stale()) { this.busy = this.urgent = false; this.duck(false); }
  },
  tone() {                                    // three bursts of one steady mid-range note. Not the real emergency broadcast tones, which may not be imitated.
    const { ctx } = audio.syn, g = ctx.createGain(), o = ctx.createOscillator(), o2 = ctx.createOscillator(), soft = ctx.createGain(), t = ctx.currentTime + .15;
    o.frequency.value = o2.frequency.value = 780; o.type = 'sine'; o2.type = 'square'; soft.gain.value = .12; g.gain.value = 0;
    o.connect(g); o2.connect(soft).connect(g); g.connect(ctx.destination);
    for (let i = 0; i < 3; i++) { const a = t + i * .6; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.24, a + .012); g.gain.setValueAtTime(.24, a + .4); g.gain.linearRampToValueAtTime(0, a + .415); }
    for (const x of [o, o2]) { x.start(t); x.stop(t + 1.65); }
    this.src = { stop() { g.disconnect(); } };
    return new Promise(r => setTimeout(r, 2050));
  },
  play(wav) {
    const { ctx } = audio.syn, rate = new DataView(wav).getUint32(24, true), pcm = new Int16Array(wav.slice(44, wav.byteLength - wav.byteLength % 2)), n = pcm.length;
    if (!n) return;
    const b = ctx.createBuffer(1, n, rate), d = b.getChannelData(0);
    let top = 1; for (const v of pcm) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < n; i += 2) { const v = Math.round((pcm[i] + (pcm[i + 1] ?? pcm[i])) / 2 / top * 40) / 40; d[i] = v; if (i + 1 < n) d[i + 1] = v; }   // half the sample rate, about 6 bits
    const s = ctx.createBufferSource(), hi = ctx.createBiquadFilter(), lo = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; hi.type = 'highpass'; hi.frequency.value = 220; lo.type = 'lowpass'; lo.frequency.value = 4800; g.gain.value = .6;
    s.connect(hi).connect(lo).connect(g).connect(ctx.destination); this.src = s;
    return new Promise(r => { s.onended = r; s.start(); setTimeout(r, n / rate * 1000 + 1500); });
  },
  backup(text) {                              // engine blocked: the computer's own voice, slow and low
    if (!window.speechSynthesis) return;
    return new Promise(r => { const u = new SpeechSynthesisUtterance(text.replace(/ay em/g, 'AM').replace(/pee em/g, 'PM')); u.lang = 'en-US'; u.rate = .9; u.pitch = .4; u.onend = u.onerror = r; speechSynthesis.speak(u); setTimeout(r, 12000); });
  },
  newAlerts(list) {                           // called when the weather service issues something new
    if (!this.audible) return;
    if (!this.urgent) this.hush();
    this.urgent = this.toned = true;
    list.forEach((a, i) => { this.told.add(alertKey(a)); this.say(`A ${spokenTitle(a)} has been issued for ${loc.name}, ${effect(a)}`.replace(/^A (?=[aeiou])/i, 'An '), !i); });
  },
  watch() {                                   // every frame
    if (!this.on) { if (this.busy) this.hush(); return; }
    if (!this.audible) return;
    const id = SCREENS[cur].id;
    if (this.said !== this.visit) {
      this.said = this.visit; if (!this.urgent) this.hush();
      this.toned = false; this.told.clear();
      if (LINES[id]) this.say(LINES[id]);
    }
    if (id !== 'alerts' || !liveAlerts().length) return;
    if (!this.toned) { this.toned = true; this.say('', true); }
    const list = alertLines(), end = AL.scroll >= alMax();
    for (const l of AL.lines) if (l.bar && (end || l.y - AL.scroll < 170)) {      // announce each alert as it scrolls into the upper half
      const a = list[l.a], k = a && alertKey(a);
      if (a && !this.told.has(k)) { this.told.add(k); this.say(`${spokenTitle(a)}, ${effect(a)}`); }
    }
  }
};
