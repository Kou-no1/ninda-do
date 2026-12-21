const GamePreview = (() => {
  let active = null;
  const data = GamePreviewData;

  function gallery() {
    const save = SaveManager.ensure();
    const cards = data.ids().map(id => {
      const info = data.game(id);
      return { id, name: info.name, sample: true, locked: !data.progress(id, save).unlocked };
    });
    NindaApp.openMenuModal({ title: "ゲームの見本", gallery: true, cards, teacherBadge: SaveManager.isTeacherMode() });
  }

  function close() {
    if (active) active();
  }

  function picture(scene) {
    const delivery = scene === "courier" || scene === "lantern";
    const mark = scene === "kanji-jin"
      ? '<path fill="#152135" d="M17 66Q24 4 48 8Q80 8 82 66Z"/><path fill="#fdcf83" d="M26 33L44 38L30 42M70 33L52 38L66 42"/><path stroke="#ef654b" stroke-width="7" d="M24 49H74L94 37"/>'
      : delivery
      ? '<rect x="22" y="19" width="52" height="40" fill="#ffedbd"/><path stroke="#a73728" stroke-width="9" d="M22 13V65M74 13V65M48 18V59"/>'
      : scene === "shippu"
      ? '<path fill="#f7cd7a" fill-rule="evenodd" d="M48 3L57 27L85 38L58 47L48 73L38 48L11 38L38 28ZM42 38a6 6 0 1 0 12 0a6 6 0 1 0-12 0"/>'
      : '<path fill="#fff0c9" d="M9 15Q26 10 47 22Q67 10 87 15V63Q68 57 47 69Q27 57 9 63Z"/><path stroke="#ba563b" stroke-width="4" d="M47 22V66M20 31L37 36M20 42L37 47M57 36L76 31M57 47L76 42"/>';
    return `<svg viewBox="0 0 360 80" aria-hidden="true">
      <circle cx="278" cy="35" r="29" fill="#ffedbd"/>
      <path fill="#395569" d="M0 62L56 19L128 61L205 33L250 64L325 27L360 53V80H0"/>
      <path fill="#213948" d="M0 73L105 46L185 74L236 56L360 69V80H0"/>
      <g class="gp-mark">${mark}</g>
      <path class="gp-cut" d="M94 76L263 4L169 51Z" fill="#fff7db"/>
      <g class="gp-lamp" fill="#ffb43f"><rect x="264" y="23" width="28" height="38" rx="12"/><path stroke="#552c19" stroke-width="5" d="M269 23H287M269 61H287"/></g>
    </svg>`;
  }

  function open(id, trigger) {
    close();
    const { scene } = data.game(id);
    const info = data.progress(id, SaveManager.ensure());
    const next = info.nextAction;
    const [word, kana, keys, a, b, c, result] = data.scenes[scene];
    // Separate engine with no event subscribers. Seeking never sends keys to the game.
    const engine = InputEngine.start(kana);
    const units = InputEngine.segment(kana);
    const offsets = [0];
    for (const key of keys) {
      engine.handleKey(key);
      offsets.push(units.slice(0, engine.progress().unitIndex).map(u => u.kana).join("").length);
    }
    const dialog = document.createElement("dialog");
    dialog.className = "gp";
    dialog.dataset.scene = scene;
    dialog.setAttribute("aria-labelledby", "gp-title");
    dialog.innerHTML = `<header><h2 id="gp-title"></h2><button type="button" data-close>とじる</button></header>
      <div class="gp-screen" aria-live="off">
        ${picture(scene)}
        <strong>${word}</strong><span class="gp-kana"><b></b><span></span></span>
        <div class="gp-keys"><b></b><span></span></div>
      </div>
      <nav aria-label="見本のコマ">${[a,b,c].map((label,i) =>
        `<button type="button" data-frame="${i}">${i+1} ${label}</button>`).join("")}</nav>
      <button type="button" class="gp-play"></button>
      <section><b>${info.unlockLabel}</b>　${info.progressText}
      <progress aria-label="かいほうまで" max="1" value="${info.progressRatio}"></progress></section>
      <footer><button type="button" data-next>${next.screen === "opponents" ? "相手をえらぶ" : next.card === "dan-exam" ? "三の試しを 見る" : "つぎの修行へ すすむ"}</button>
      ${next.practice ? '<button type="button" data-practice>まずは「けいこ」であそぶ</button>' : ""}</footer>`;
    const get = s => dialog.querySelector(s);
    get("h2").textContent = info.displayName + " ／ あそびかた";
    const steps = Array.from(dialog.querySelectorAll("[data-frame]"));
    const play = get(".gp-play");
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const reduced = () => media.matches || document.body.dataset.reduceMotion === "true";
    let elapsed = 0, timer = null, start = 0;
    const length = 2200;
    function draw() {
      const frame = Math.floor(elapsed / length);
      const part = elapsed / length - frame;
      const fraction = frame === 0 ? 0 : frame === 2 ? 1 : Math.min(1, part * 1.15);
      const count = Math.floor(keys.length * fraction);
      dialog.dataset.frame = frame;
      steps.forEach((button, i) => button.setAttribute("aria-current", String(frame === i)));
      get(".gp-kana b").textContent = frame === 2 ? "" : kana.slice(0, offsets[count]);
      get(".gp-kana span").textContent = frame === 2 ? result : kana.slice(offsets[count]);
      get(".gp-keys b").textContent = keys.slice(0, count);
      get(".gp-keys span").textContent = keys.slice(count);
      const mark = get(".gp-mark");
      const move = scene === "courier" || scene === "lantern";
      mark.setAttribute("transform", "translate(" + (move ? 6 + fraction * 224 : 132) + " 0)");
      if (scene === "shippu") mark.setAttribute("transform", "translate(132 0) rotate(" + fraction * 360 + " 48 38)");
      get(".gp-cut").style.display = scene === "kanji-jin" && frame === 2 && (part < .22 || reduced()) ? "block" : "none";
      mark.style.opacity = scene === "kanji-jin" && frame === 2 ? Math.max(0, 1 - part * 3) : 1;
    }
    function pause() {
      clearInterval(timer);
      timer = null;
      play.textContent = reduced() ? "つぎのコマ" : "再生";
    }
    function resume() {
      pause();
      if (reduced()) return;
      start = performance.now() - elapsed;
      play.textContent = "一時停止";
      timer = setInterval(() => {
        elapsed = (performance.now() - start) % (3 * length);
        draw();
      }, 50);
    }
    function select(i) {
      pause();
      elapsed = (i + (i === 0 ? 0 : .5)) * length;
      draw();
    }
    function motionChanged() {
      if (reduced()) select(Math.floor(elapsed / length));
      else if (timer === null) pause();
    }
    const observer = new MutationObserver(motionChanged);
    function dispose() {
      if (active !== dispose) return;
      active = null;
      pause();
      observer.disconnect();
      media.removeEventListener("change", motionChanged);
      window.removeEventListener("pagehide", dispose);
      dialog.close();
      dialog.remove();
      if (trigger?.isConnected) trigger.focus();
    }
    active = dispose;
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-reduce-motion"] });
    media.addEventListener("change", motionChanged);
    window.addEventListener("pagehide", dispose);
    dialog.oncancel = dialog.onclose = get("[data-close]").onclick = dispose;
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dispose();
    };
    steps.forEach((button, i) => button.onclick = () => select(i));
    play.onclick = () => {
      if (reduced()) select((Math.floor(elapsed / length) + 1) % 3);
      else if (timer === null) resume();
      else pause();
    };
    get("[data-next]").onclick = () => {
      dispose();
      if (next.screen === "opponents") KanjiBattleManager.open();
      else if (next.screen === "stage") NindaApp.openStageMenu(next.stageId);
      else NindaApp.openJissenMenu({ focusCard: next.card });
    };
    if (next.practice) get("[data-practice]").onclick = () => { dispose(); KanjiBattleManager.openKeiko(); };
    document.body.append(dialog);
    draw();
    dialog.showModal();
    resume();
  }
  return { gallery, open, close, isOpen: () => !!active };
})();
