const AudioManager = globalThis.AudioManager = (function () {
  "use strict";

  let ctx = null;
  let ready = false;

  function init() {
    if (ready) return;
    ready = true;
    const resume = () => {
      if (!enabled("se") && !enabled("voice")) return;
      if (!ctx && (window.AudioContext || window.webkitAudioContext)) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (!ctx) return;
      const remove = () => {
        document.removeEventListener("keydown", resume);
        document.removeEventListener("pointerdown", resume);
      };
      if (ctx.state === "suspended") ctx.resume().then(remove).catch(() => {});
      else remove();
    };
    document.addEventListener("keydown", resume);
    document.addEventListener("pointerdown", resume);
  }

  function enabled(kind) {
    const save = SaveManager.load();
    if (!save) return true;
    return kind === "voice" ? save.settings.voice : save.settings.se;
  }

  function tone(freq, duration, type, gainValue, delay) {
    if (!enabled("se")) return;
    if (!ctx) return;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "triangle";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(gainValue || 0.035, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
    return osc;
  }

  function correct() { tone(740, 0.06, "triangle", 0.025); }
  function lantern() {
    tone(659, 0.10, "sine", 0.022);
    tone(988, 0.15, "sine", 0.018, 0.09);
  }
  function miss() { tone(150, 0.12, "square", 0.018); }
  function shuriken() {
    if (!enabled("se") || !ctx) return;
    const start = ctx.currentTime;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * 0.04)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1800, start);
    gain.gain.setValueAtTime(0.012, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.04);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + 0.05);
    tone(1800, 0.025, "triangle", 0.008, 0.01);
  }
  function reward(joy) {
    const notes = joy ? [tone(92, .32, "sine", .08), tone(165, .12, "triangle", .03),
      ...[523,659,784,1046].map((f,i) => tone(f,.36,"sine",.035,.05+i*.085))]
      : [tone(440,.32,"sine",.017), tone(659,.4,"sine",.014,.15)];
    return () => notes.forEach(note => note?.stop());
  }
  function pass() { [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.12, "triangle", 0.03, i * 0.08)); }
  function rankUp() {
    tone(100, 0.12, "sine", 0.045, 0);
    tone(120, 0.12, "sine", 0.045, 0.18);
    [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.16, "triangle", 0.03, 0.32 + i * 0.09));
  }

  function speak(text) {
    if (!enabled("voice") || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(String(text));
    utterance.lang = "ja-JP";
    utterance.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  function cancelSpeech() { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }

  return { init, reward, correct, miss, shuriken, lantern, pass, rankUp, speak, cancelSpeech };
})();
