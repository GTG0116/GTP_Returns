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
    // One knob per audio context, in a normal list on purpose. Held loosely (WeakRef), Safari threw the knob away while it was still
    // playing, and with nothing left to turn back up the game stayed silent after the first mute.
    const knobs = [];
    const AN = win.AudioNode && win.AudioNode.prototype;
    if (AN) {
      const connect = AN.connect, disconnect = AN.disconnect, made = new WeakMap();
      const isOut = n => { try { return !!n && n.context && n === n.context.destination && typeof n.context.startRendering !== "function"; } catch (e) { return false; } };   // offline contexts don't make sound: leave them alone
      const knob = out => {
        let g = made.get(out);
        if (!g) { g = out.context.createGain(); g.gain.value = off ? 0 : 1; connect.call(g, out); made.set(out, g);
          for (let i = knobs.length - 1; i >= 0; i--) if (knobs[i].out.context.state === "closed") knobs.splice(i, 1);   // finished for good
          knobs.push({ g, out }); }
        return g;
      };
      AN.connect = function (to, ...rest) {
        if (!isOut(to)) return connect.call(this, to, ...rest);
        connect.call(this, knob(to), ...rest); return to;
      };
      AN.disconnect = function (to, ...rest) { return disconnect.call(this, ...(arguments.length ? [isOut(to) ? knob(to) : to, ...rest] : [])); };
    }

    // ----- <audio> and <video> -----
    const media = new Set(), wants = new WeakMap();   // media: every player in use; wants: the game's own muted setting
    const MP = win.HTMLMediaElement && win.HTMLMediaElement.prototype;
    const real = MP && Object.getOwnPropertyDescriptor(MP, "muted");
    let sweepAt = 200;
    const add = el => {
      if (!real || media.has(el)) return;
      if (!wants.has(el)) wants.set(el, real.get.call(el));
      media.add(el); real.set.call(el, off || wants.get(el));
      if (media.size < sweepAt) return;   // games that make a new player per sound: let go of the finished ones (play() brings one back)
      for (const x of media) if (x !== el && x.paused && !x.isConnected && !x.autoplay) { media.delete(x); real.set.call(x, wants.get(x)); }
      sweepAt = media.size + 200;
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
      for (const k of knobs) k.g.gain.value = off ? 0 : 1;
      for (const el of media) real.set.call(el, off || wants.get(el));
      if (off && sp && sp.speaking) sp.cancel();
    });
  }

  install(window);
  window.GTPSetMute = on => { off = !!on; apply.forEach(f => { try { f(); } catch (e) {} }); return found(); };   // called by play.html. Returns how many sound sources it controls, handy for checking a new game
})();
