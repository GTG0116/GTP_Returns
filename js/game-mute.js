// Runs inside every game (first script in each games/*.html) so the MUTE button in play.html can silence it.
// Games make sound two ways, and both are covered: Web Audio (everything goes through a volume knob of ours just before the speakers)
// and <audio>/<video> (muted, while the game still sees its own setting). The game keeps running and never reloads.
(function () {
  let off = false;
  try { off = localStorage.getItem("gtp-mute") === "1"; } catch (e) {}
  const apply = new Set();   // one "apply the current setting" function per window: the game, plus any frames it makes on this site
  const counts = [], found = () => counts.reduce((n, f) => n + f(), 0);

  function install(win) {
    try { if (win.__gtpMute) return; win.__gtpMute = true; } catch (e) { return; }   // a frame from another site can't be reached

    // ----- Web Audio -----
    const knobs = [];   // WeakRefs, so finished contexts can be cleaned up
    const AN = win.AudioNode && win.AudioNode.prototype;
    if (AN) {
      const connect = AN.connect, disconnect = AN.disconnect, made = new WeakMap();
      const isOut = n => { try { return !!n && n.context && n === n.context.destination && typeof n.context.startRendering !== "function"; } catch (e) { return false; } };   // offline contexts don't make sound: leave them alone
      const knob = out => {
        let g = made.get(out);
        if (!g) { g = out.context.createGain(); g.gain.value = off ? 0 : 1; connect.call(g, out); made.set(out, g); knobs.push(new WeakRef(g)); }
        return g;
      };
      AN.connect = function (to, ...rest) {
        if (!isOut(to)) return connect.call(this, to, ...rest);
        connect.call(this, knob(to), ...rest); return to;
      };
      AN.disconnect = function (to, ...rest) { return disconnect.call(this, ...(arguments.length ? [isOut(to) ? knob(to) : to, ...rest] : [])); };
    }

    // ----- <audio> and <video> -----
    const media = new Map(), wants = new WeakMap();   // media: a ref per element; wants: the game's own muted setting
    const refs = new WeakMap();
    const MP = win.HTMLMediaElement && win.HTMLMediaElement.prototype;
    const real = MP && Object.getOwnPropertyDescriptor(MP, "muted");
    const add = el => {
      if (!real || refs.has(el)) return;
      const r = new WeakRef(el); refs.set(el, r); media.set(r, 1); wants.set(el, real.get.call(el));
      if (off) real.set.call(el, true);
      if (media.size % 200 === 0) for (const x of media.keys()) if (!x.deref()) media.delete(x);
    };
    if (real) {
      Object.defineProperty(MP, "muted", { configurable: true, enumerable: true,
        get() { return wants.has(this) ? wants.get(this) : real.get.call(this); },
        set(v) { add(this); wants.set(this, !!v); real.set.call(this, off || !!v); } });
      const play = MP.play;
      MP.play = function () { add(this); return play.call(this); };
      const auto = Object.getOwnPropertyDescriptor(MP, "autoplay");
      if (auto) Object.defineProperty(MP, "autoplay", { configurable: true, enumerable: true, get: auto.get, set(v) { add(this); auto.set.call(this, v); } });
    }

    // ----- spoken voices -----
    const sp = win.speechSynthesis, SP = win.SpeechSynthesis && win.SpeechSynthesis.prototype;
    if (SP) { const speak = SP.speak; SP.speak = function (u) { if (off) try { u.volume = 0; } catch (e) {} return speak.call(this, u); }; }

    // ----- players and frames written into the page -----
    const frame = f => { try { install(f.contentWindow); } catch (e) {} };
    const look = n => {
      if (n.nodeType !== 1) return;
      for (const el of [n, ...n.querySelectorAll("audio,video,iframe")]) {
        if (el.localName === "audio" || el.localName === "video") add(el);
        else if (el.localName === "iframe") { frame(el); el.addEventListener("load", () => frame(el)); }
      }
    };
    new win.MutationObserver(list => { for (const m of list) m.addedNodes.forEach(look); }).observe(win.document, { childList: true, subtree: true });
    if (win.document.documentElement) look(win.document.documentElement);

    counts.push(() => knobs.length + media.size);
    apply.add(() => {
      for (const r of knobs) { const g = r.deref(); if (g) g.gain.value = off ? 0 : 1; }
      for (const r of media.keys()) { const el = r.deref(); if (el) real.set.call(el, off || wants.get(el)); else media.delete(r); }
      if (off && sp && sp.speaking) sp.cancel();
    });
  }

  install(window);
  window.GTPSetMute = on => { off = !!on; apply.forEach(f => { try { f(); } catch (e) {} }); return found(); };   // called by play.html. Returns how many sound sources it controls, handy for checking a new game
})();
