const Tomoshibi = globalThis.Tomoshibi = (() => {
  "use strict";
  const count = 10;
  const byId = id => document.getElementById(id);

  function items(stage) {
    const source = globalThis[stage.wordsRef];
    const kind = stage.type === "nyumon" ? "letter" : source.words.length ? "word" : source.in.length ? "in" : "sentence";
    const texts = kind === "letter" ? source.sections[stage.id]
      : kind === "in" ? source.in : kind === "word" ? source.words : source.sentences;
    const keys = LearningManager.stageSets(stage.id).keys;
    // The default romanization shown by the guide must also use learned keys.
    const pool = texts.filter(text => InputEngine.isTypeable(text, keys)
      && [...InputEngine.preferredRomaji(text)].every(key => keys.has(key)));
    return TrainingManager.sample(pool, count).map(text => ({ text, kind }));
  }

  function road() {
    const lamps = Array.from({length: count}, (_, i) => {
      const x = 47 + i * 78;
      const y = 60 + 14 * Math.sin(i * .85);
      return `<g class="tom-lamp" transform="translate(${x} ${y})">
        <path fill="#152337" stroke="#c7b894" d="M-4 13h8v19h6v4h-20v-4h6z"/>
        <circle class="tom-glow" r="52" fill="url(#tom-light)"/>
        <path fill="#182839" stroke="#ead7ac" d="M-23-15Q-7-17 0-30Q7-17 23-15L18-11H-18Z"/>
        <rect class="tom-paper" x="-15" y="-11" width="30" height="27" rx="6" stroke="#e2ceb0"/>
        <path stroke="#182839" stroke-width="2" fill="none" d="M-15-5H15M-15 10H15M-17 17H17"/>
        <path class="tom-flame" fill="#fffbe2" d="M0-5Q1 0 6 2Q3 4 0 10Q-2 5-6 2Z"/>
      </g>`;
    }).join("");
    return `<svg class="tom-road" viewBox="0 0 800 128" aria-hidden="true">
      <defs><radialGradient id="tom-light"><stop stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>
      <rect width="800" height="128" fill="#11233c"/>
      <circle cx="669" cy="33" r="25" fill="#fff2c6"/>
      <path fill="#304c60" d="M0 50L94 8 167 49 231 21 282 48 373 14 481 63 584 23 640 53 751 11 800 37V128H0Z"/>
      <path fill="#183741" d="M0 26L126 71 210 40 350 90 490 36 608 70 800 26V128H0Z"/>
      <path fill="none" stroke="#56717b" stroke-width="17" d="M-20 89Q130 122 275 99T538 96T820 108"/>
      <path stroke="#f9dea0" stroke-width="3" stroke-linecap="round" d="M52 12h0M172 22h0M308 13h0M481 21h0M545 10h0M710 17h0"/>
      ${lamps}</svg>`;
  }

  function guideLevel(id) {
    const times = SaveManager.ensure().tomoshibi.lit[id] || 0;
    return times === 0 ? 3 : times === 1 ? 2 : 0;
  }

  function start(id = NindaApp.selectedStageId()) {
    if (!SaveManager.stageUnlocked(id)) return;
    const stage = TrainingManager.stageById(id);
    const level = guideLevel(id);
    TrainingManager.stop(false);
    NindaApp.showScreen("S2");
    const mount = byId("tomMount");
    const controls = byId("tomControls");
    mount.innerHTML = road() + '<strong role="status"></strong>';
    const lamps = mount.querySelectorAll(".tom-lamp");
    const status = mount.querySelector("strong");
    controls.innerHTML = '<select aria-label="道をえらぶ"></select><button>ガイドを出す</button>';
    const select = controls.querySelector("select");
    const guide = controls.querySelector("button");
    for (const entry of CURRICULUM_DATA.stages) {
      if (SaveManager.stageUnlocked(entry.id)) select.add(new Option(entry.label, entry.id, false, entry.id === id));
    }
    select.onchange = () => start(select.value);
    select.onkeydown = event => {
      // 同じ道で閉じると change は来ない。文字はそのまま既存の打鍵処理へ渡す。
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229) return;
      if (event.key.length !== 1 || event.key === " ") return;
      if (event.repeat || /[0-9]/.test(event.key)) {
        event.preventDefault(); // 数字による級の先頭一致や長押しでの変更を防ぐ
        return;
      }
      byId("promptKana").focus({preventScroll: true});
    };
    let last = -1;
    TrainingManager.startRunner({
      screen: "S2", stageId: "tomoshibi", contentStageId: id, guideKeys: LearningManager.stageSets(id).keys, mode: "training",
      title: "灯ともし道", items: items(stage), guideLevel: level, rescue: false, resultActions: false,
      onStart() {
        byId("S2").classList.add("tom-mode");
        guide.hidden = level === 3;
        guide.onclick = () => {
          TrainingManager.showGuide();
          guide.hidden = true;
          byId("promptKana").focus();
        };
      },
      onUpdate(_, run) {
        mount.classList.toggle("tom-blue", run.guideLevel === 0);
        if (last === run.completedItems) return;
        last = run.completedItems;
        lamps.forEach((lamp, i) => lamp.classList.toggle("lit", i < last));
        status.textContent = `${last} / 10 こ　ともった`;
      },
      onCancel() {
        byId("S2").classList.remove("tom-mode");
        controls.replaceChildren();
        mount.replaceChildren();
      },
      onComplete(_, run) {
        // 保存後の段階を次の開始時と同じ関数で確認する。
        const next = guideLevel(id);
        const notice = SaveManager.isTeacherMode() || next === level ? ""
          : next === 2 ? "つぎは 手の絵が きえるよ" : "つぎは 青い灯に ちょうせん";
        TrainingManager.openModal({
          title: "10こ ともった！", resultEnterDelay: 800, escapeActionId: "home",
          bodyHtml: `<p>${stage.label}　${run.guideLevel ? "道が あかるく なったね" : "ガイドなしで 青い灯が ともったね"}</p>`
            + (notice ? `<p>${notice}</p>` : ""),
          actions: [
            { id: "again", label: "もういちど", primary: true, run: () => start(id) },
            { id: "home", label: "さとへもどる", run: () => TrainingManager.stop(true) }
          ]
        });
      }
    });
  }
  return { start, items };
})();
