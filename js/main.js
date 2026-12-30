const APP_VERSION = "1.28.0";
const TEACHER_PASSCODE = "2361";

const UI_TEXT = globalThis.UI_TEXT = {
  appName: "忍打道 —NINDA DO—",
  pwa: {
    title: "アプリとオフライン", preparing: "オフラインのじゅんび中。",
    ready: "オフラインでしゅぎょうできるよ。",
    failed: "じゅんびできなかったよ。ネットにつないで、もういちどためしてね。",
    update: "あたらしい版のじゅんびができたよ。忍打道をすべてとじて、ひらきなおしてね。",
    installed: "アプリはインストールずみだよ。", install: "アプリを入れる", retry: "じゅんびをやりなおす",
    manual: "ブラウザのメニューに「インストール」や「ホーム画面に追加」があれば、そこからも入れられるよ。"
  },
  catch: "型（かた）をきわめた者だけが、疾風（はやて）をゆるされる。——それが、忍打道。",
  fail: "まだ機（き）は熟していない。もういちど修行だ！",
  noPractice: "まずは一回、しゅぎょうしてからいどもう。",
  keyboardOnly: "このアプリはキーボードをつないであそんでね",
  menuTraining: "<ruby>修行<rt>しゅぎょう</rt></ruby>",
  menuExam: "<ruby>試<rt>ため</rt></ruby>し",
  lantern: {
    desc: "ひつなぎびん。ミスなしで{count}本とどけると、ちょうちんがともって{seconds}びょうのびるよ。",
    best: "じこベスト {count}本", first: "まずは1本とどけよう",
    retry: "同じ道でもう一便", result: "灯つなぎ便のきろく",
    lights: "ちょうちん {lit}／{max}こ",
    hudNext: "あかり {lights}こ ／ ミスなし あと{remaining}本で＋{bonus}びょう",
    hudFull: "ぜんぶともった！ 合計＋{total}びょう",
    justLit: "あかりがともった！ ＋{seconds}びょう",
    hudTarget: "目ひょう {target}本", hudReached: "目ひょうクリア！ いま{deliveries}本",
    next: "つぎは{target}本。あと{gap}本でじこベスト！", demo: "つぎの目ひょうは{target}本"
  },
  garden: {
    title: "里のにわ", choose: "そだてるものをえらぶ", selected: "おせわ中", complete: "そだちきったよ",
    hint: "入門や級の修行、ことばや文の実戦をおえると、えらんだ草木がひとつそだつよ。",
    empty: "どの草木をそだてよう？", preview: "先生の見本", practice: "修行にいく", grew: "{plant}がそだったよ。いまは「{stage}」！"
  },
  menuJissen: "<ruby>実戦<rt>じっせん</rt></ruby>の<ruby>間<rt>ま</rt></ruby>",
  trainingDesc: {
    in: "あたらしいキーを、ゆびにおぼえさせる。",
    word: "ならったかなで、ことばをうつ。",
    sentence: "みじかい文で、心眼にそなえる。",
    letter: "もじのばしょを、ひとつずつおぼえる。"
  },
  examDesc: "ごうかくすれば、つぎへすすめる。",
  guideLevel: {
    0: "ガイドなし",
    1: "ローマ字だけ",
    2: "ローマ字とキーボード",
    3: "ぜんぶのガイド"
  },
  lockedPractice: "まず修行を1かいやろう",
  noBanzukeRecord: "まだ記録なし",
  danMeta: {
    exam: "三の試し",
    kpmUnit: "打/分"
  },
  secretDan: {
    hiddenName: "？？？",
    hiddenDesc: "まだ、その名を知らぬ",
    revealToast: "あらたな影が、道の先に見えた"
  },
  kanjiDisplaySetting: "かんじで ひょうじ（ふりがなつき）",
  returnFrontier: "つづきの修行",
  backup: { title: "ぜんぶの記録をバックアップ", export: "バックアップをとる", import: "ファイルからもどす", compare: "もどす前にかくにん", confirm: "この記録にもどす", cancel: "やめる", warning: "今の記録は、このファイルの記録に入れかわるよ。", saved: "記録をもどしたよ。", error: "ファイルをよめません。忍打道のバックアップをえらんでね。" },
  observation: { title: "先生の運指かくにん表", note: "アプリがわかるのは、キーの正しさです。指のつかい方は、先生が目でかくにんします。このチェックは児童の進み具合に保存しません。", print: "かくにん表をいんさつする" },
  growth: { title: "修行のあゆみ", empty: "修行をおえると、ここに記録がのこるよ。", date: "日", stage: "修行", accuracy: "正確率", rhythm: "気配", combo: "最大連撃", compare: "まえの自分とくらべる", points: "ポイント", improved: "よくなったキー" },
  learning: {
    title: "修行帳", today: "きょうの修行", tabs: { today: "きょう", mini: "小修行", missions: "任務", keys: "キー", reading: "読書", literature: "書庫", lessons: "課題", wardrobe: "身じたく", shared: "同じお題" },
    mixHint: "ここを もういちど",
    planNames: { mix: "きょうのまぜ修行", review: "ならった型を、もういちど", practice: "つづきの型を、たしかめる", mini: "にがてを、ひとつずつ" },
    chooseDrill: "小修行をえらぶ", questions: "問", review: "おさらい", small: "小修行", back: "修行帳へ", accuracy: "正確率",
    noPenalty: "休んでも、手に入れた灯りは消えません。自分のペースで、つづけよう。",
    noPair: "とりちがえの記録は、まだありません。", notLearned: "このかなをならうと、ひらきます。",
    missions: "任務帳", nextStory: "ひとつ前の任務をおえると、お話がひらきます。",
    goalNames: { practice: "正確率{accuracy}%以上の修行", review: "おさらい", calm: "気配が静・不動の修行", reading: "読んだ名文", delivered: "とどけた巻物" },
    keys: "キーの習熟図", keyLegend: "○ {secure}%以上 ／ △ {developing}%以上 ／ ・ もうひと修行 ／ — 記録が少ない",
    fingersHonest: "ここでわかるのは、キーの正確率です。正しい指でうてているかは、自分と先生でたしかめよう。",
    reading: "名文の読書帳", readingEmpty: "実戦や番付で名文をひとつうちおえると、ここで読めます。", preview: "先生プレビュー",
    lessons: "課題巻物", import: "課題ファイルをひらく", lessonEmpty: "先生からもらった課題ファイルをえらんでね。", start: "課題をはじめる", completed: "うちおえた課題", stageLocked: "この級の型をならうと、はじめられます。",
    create: "先生の課題づくり", lessonTitle: "課題の名まえ", stage: "級", kind: "お題のしゅるい", items: "お題（1行にひとつ）", rights: "自分で作った文、または使ってよい文です。", export: "課題ファイルをつくる", exported: "課題ファイルをつくりました。児童の記録は変わりません。",
    kindNames: { letter: "もじ", in: "いん", word: "ことば", sentence: "文" }, demo: "記録せずためす", accept: "この課題に入れかえる", cancel: "やめる",
    invalidStage: "級をえらびなおしてね。", invalidLesson: "忍打道の課題ファイルをえらんでね。", invalidTitle: "課題の名まえは、40文字までで書いてね。", invalidItem: "お題をたしかめてね。", lockedKeys: "まだならっていないキーがあります。", lockedKana: "まだならっていないかながあります。", rightsRequired: "お題の重なりと、使ってよい文かをたしかめてね。", fileLarge: "課題ファイルが大きすぎます。"
  },
  readability: { title: "読みやすさ", size: "文字を大きく", spacing: "行の間をひろく", symbols: "ゆびの記号も見せる", motion: "動きをひかえる", teacherLessons: "先生の課題巻物をつくる" },
  literature: { title: "<ruby>名文<rt>めいぶん</rt></ruby>アドバンスド", courses: "名文のコース", works: "作品・ぬきがき", parts: "問", author: "作者", allAuthors: "すべての作者", locked: "じょうにんになると、めいぶんのしゅぎょうがひらきます。", read: "おわりまでうつ", readDesc: "じかんを気にせず、入っている文を順にうつ。", timed: "タイムアタック", timedDesc: "同じ作品のことばで、じかんをきめて修行する。", seconds: "びょう", back: "書庫へもどる", finished: "収録ぶんをうちきった", notFinished: "まだうちきっていません", result: "名文の修行の記録", bookRecords: "作品のあゆみ", noBooks: "書庫で文をうちきると、作品の記録がのこります。", part: "{title} ／ {index} / {total}", untimed: "時間なし ／ ローマ字ガイド", unlockLabel: "上忍から", catalog: "4つのコース ／ 作品をえらぶ" },
  coach: { title: "ししょうのひとこと", pair: "{a}と{b}のばしょを、ゆびでたしかめよう。うったら、かまえにもどそう。", key: "{key}のばしょを、もういちどたしかめよう。あわてず、正しい指でうとう。", calm: "正しく、ひと打ちずつうてたね。つぎも、ゆびとかまえをたしかめよう。", action: "この小修行をする", review: "この型をおさらいする" },
  wardrobe: { title: "忍者の身じたく", slots: { head: "ずきん", belt: "おび", bag: "巻物ぶくろ" }, equipped: "身につけています", equip: "身につける", locked: "まだ修行中", preview: "先生プレビュー", note: "身じたくで点数や速さは変わりません。手に入れたものは、休んでもなくなりません。", avatar: "身じたくをした忍者" },
  shared: { title: "共通お題の合言葉", create: "合言葉をつくる", course: "便", seed: "お題の番号", code: "合言葉", import: "合言葉をたしかめる", start: "この道ではじめる", select: "コピー用にえらぶ", invalid: "合言葉がちがうみたい。ぜんぶ入っているか、たしかめてね。", outdated: "お題の版がちがいます。今の版で合言葉をつくりなおしてね。", note: "同じ合言葉なら、お題の順も同じです。記録はこの端末だけにのこり、どこにも送りません。", locked: "この便の段位になると、はじめられます。", result: "今回の合言葉", generated: "合言葉をつくりました。", same: "共通お題" },
  courier: { seconds: "びょう", best: "じこベスト", locked: "に昇段するとひらく", back: "もどる", choose: "便をえらぶ", courses: "つの便", delivered: "とどけた巻物", fast: "門に着く前にとどけた巻物", points: "荷物点", waiting: "門でまっています。つづきをうとう。", onWay: "巻物をはこんでいます。", scene: "月の下で、忍者が巻物をはこぶ里の道", newRun: "あたらしい道を走る", newDesc: "お題の順をかえて、巻物をとどける。", ghostRun: "前回の道を、分身と走る", ghostDesc: "前回と同じお題で、自分の分身と走る。", noGhost: "一回おえると、分身がのこります。", ghost: "前回の自分", shortcut: "庭への道がひらいた", destination: "とどけ先", arrived: "便をおえました", routeCount: "とどけ先", ghostNote: "分身は前回の自分です。先生のデモは記録しません。", sharedDesc: "合言葉で、同じお題の道を走る。" }
};

const NindaApp = globalThis.NindaApp = (function () {
  "use strict";

  const screens = ["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"];
  let currentScreen = "S0";
  let teacherStageId = "";
  let teacherDanTargetId = "";
  let menuState = null;
  let menuKeyListenerReady = false;
  const revealedSecretDans = new Set();

  function byId(id) {
    return document.getElementById(id);
  }

  function init() {
    VillageArt.mount();
    const logo = byId("logoMount");
    if (logo) logo.innerHTML = SVG_ICONS.logo();
    wireNavigation();
    byId("notebookButton").textContent = UI_TEXT.learning.title;
    byId("notebookTitle").textContent = UI_TEXT.learning.title;
    byId("todayButton").textContent = "つぎの修行";
    byId("openGarden").textContent = byId("gardenTitle").textContent = UI_TEXT.garden.title;
    byId("gardenPractice").textContent = UI_TEXT.garden.practice;
    VillageArt.markNavigation();
    wireEntry();
    wireImeGuard();
    wireEscape();
    AudioManager.init();
    applyTheme();
    if (SaveManager.load()) {
      byId("continueButton").hidden = false;
    }
    showScreen(SaveManager.load() ? "S1" : "S0");
    if (SaveManager.hasBrokenSave()) {
      byId("brokenSave").hidden = false;
      byId("nameForm").querySelector("button[type=submit]").textContent = "あたらしくはじめる";
    }
  }

  function wireHeroMovie() {
    const movie = byId("heroMovie");
    const control = byId("heroMotion");
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const hero = byId("battleHero");
    let stopped = false, failed = false, visible = true;
    function sync() {
      const still = failed || media.matches || document.body.dataset.reduceMotion === "true";
      control.hidden = still;
      control.textContent = stopped ? "▶" : "Ⅱ";
      control.setAttribute("aria-label", stopped ? "映像を再生" : "映像を一時停止");
      if (still) movie.classList.remove("playing");
      if (still || stopped || !visible || document.hidden || byId("S1").hidden ||
          !byId("menuOverlay").hidden || document.querySelector("dialog.gp[open]")) {
        movie.pause();
        return;
      }
      if (!movie.paused) return;
      movie.muted = true;
      movie.play().catch(error => {
        if (error.name === "AbortError") return;
        if (error.name === "NotAllowedError") stopped = true;
        else failed = true;
        sync();
      });
    }
    movie.addEventListener("playing", () => movie.classList.add("playing"));
    movie.addEventListener("error", () => { failed = true; sync(); });
    control.addEventListener("click", () => { stopped = !stopped; sync(); });
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", () => movie.pause());
    window.addEventListener("pageshow", sync);
    const changes = new MutationObserver(sync);
    changes.observe(document.body, { childList: true, attributes: true, attributeFilter: ["data-reduce-motion"] });
    for (const id of ["S1", "menuOverlay"]) changes.observe(byId(id), { attributes: true, attributeFilter: ["hidden"] });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(hero);
    }
  }

  function wireNavigation() {
    document.querySelectorAll("[data-screen]").forEach((button) => {
      button.addEventListener("click", () => showScreen(button.dataset.screen));
    });
    document.querySelectorAll(".backHome").forEach((button) => {
      button.addEventListener("click", () => {
        if (!TrainingManager.hasSession() || confirm("修行をやめて、さとにもどる？")) {
          TrainingManager.stop(true);
        }
      });
    });
    byId("tomButton").addEventListener("click", () => Tomoshibi.start());
    byId("trainingButton").addEventListener("click", () => {
      if (SaveManager.isTeacherMode() && teacherDanTargetId) {
        openJissenMenu();
        return;
      }
      openStageMenu(currentStage().id);
    });
    byId("examButton").addEventListener("click", () => {
      if (SaveManager.isTeacherMode() && teacherDanTargetId) {
        openJissenMenu();
        return;
      }
      openStageMenu(currentStage().id);
    });
    const hero = byId("battleHero");
    wireHeroMovie();
    hero.addEventListener("click", () => {
      if (KanjiBattleManager.battleUnlocked(SaveManager.ensure())) KanjiBattleManager.open();
      else GamePreview.open("kanji-jin", hero);
    });
    byId("gameSamples").addEventListener("click", GamePreview.gallery);
    byId("jissenButton").addEventListener("click", openJissenMenu);
    byId("frontierButton").addEventListener("click", () => openStageMenu(SaveManager.ensure().unlockedStage));
    byId("todayButton").addEventListener("click", () => {
      const goal = LearningManager.nextGoal(SaveManager.ensure(), SaveManager.day());
      if (goal.id === "review") LearningManager.runPractice(goal.stage, "review");
      else if (goal.id === "practice") TrainingManager.start(goal.stage);
      else if (goal.id === "exam") ExamManager.start(goal.stage);
      else openJissenMenu();
    });
    byId("gardenPractice").addEventListener("click", () => {
      if (SaveManager.ensure().dan !== "none") openJissenMenu({ gardenOnly: true });
      else openStageMenu(currentStage().id, { gardenOnly: true });
    });
  }

  function wireEntry() {
    const form = byId("nameForm");
    const picker = byId("recoverFile");
    byId("recoverSave").onclick = () => picker.click();
    picker.onchange = async () => {
      const file = picker.files[0];
      picker.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const backup = SaveManager.parseBackup(text);
        if (currentScreen !== "S0" || !confirm(backup.name+" の記録にもどす？")) return;
        SaveManager.restoreBackup(text);
        byId("brokenSave").hidden = true;
        byId("continueButton").hidden = false;
        showScreen("S1");
      } catch { alert(UI_TEXT.backup.error); }
    };
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      startNew("nyumon1");
    });
    byId("startKyu10").addEventListener("click", () => startNew("kyu10"));
    byId("continueButton").addEventListener("click", () => showScreen("S1"));
  }

  function startNew(stageId) {
    SaveManager.load();
    if (SaveManager.hasBrokenSave() && !confirm("まえの記録をのこして、あたらしくはじめる？")) return;
    byId("brokenSave").hidden = true;
    const name = byId("ninjaName").value || "しのびまる";
    SaveManager.create(name, stageId);
    applyTheme();
    byId("continueButton").hidden = false;
    showScreen("S1");
  }

  function handleStart(event, stageId) {
    if (event) event.preventDefault();
    startNew(stageId || "nyumon1");
    return false;
  }

  function wireImeGuard() {
    const overlay = byId("imeOverlay");
    const closeButton = byId("imeOverlayClose");
    let imeOverlayOpen = false;
    function isEditableTarget(target) {
      return !!(target && target.closest && target.closest("input, textarea, [contenteditable]"));
    }
    function isPlayActive() {
      return (currentScreen === "S2" || currentScreen === "S3") && TrainingManager.isActive();
    }
    function showImeOverlay(event) {
      if (!isPlayActive() || isEditableTarget(event && event.target)) return;
      overlay.hidden = false;
      imeOverlayOpen = true;
      TrainingManager.setPaused(true);
      if (closeButton) closeButton.focus();
    }
    function hideImeOverlay() {
      overlay.hidden = true;
      imeOverlayOpen = false;
      TrainingManager.setPaused(false);
    }
    document.addEventListener("compositionstart", showImeOverlay);
    document.addEventListener("compositionend", hideImeOverlay);
    document.addEventListener("keydown", (event) => {
      if (isEditableTarget(event.target)) return;
      if ((event.isComposing || event.keyCode === 229) && isPlayActive()) {
        showImeOverlay(event);
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!imeOverlayOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        hideImeOverlay();
        return;
      }
      if (event.isComposing === false && event.key && event.key.length === 1) {
        event.preventDefault();
        event.stopImmediatePropagation();
        hideImeOverlay();
      }
    });
    if (closeButton) closeButton.addEventListener("click", hideImeOverlay);
  }

  function wireEscape() {
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const resultOverlay = byId("resultOverlay");
      if (resultOverlay && !resultOverlay.hidden) return;
      const menuOverlay = byId("menuOverlay");
      if (menuOverlay && !menuOverlay.hidden) return;
      if (currentScreen === "S8") {
        showScreen("S1");
        return;
      }
      if ((currentScreen === "S2" || currentScreen === "S3") && TrainingManager.hasSession()) {
        event.preventDefault();
        if (confirm("修行をやめて、さとにもどる？")) TrainingManager.stop(true);
      }
    });
  }

  function showScreen(id) {
    GamePreview.close();
    applyTheme();
    currentScreen = id;
    screens.forEach((screenId) => {
      const el = byId(screenId);
      if (el) el.hidden = screenId !== id;
    });
    if (id === "S1") renderHome();
    if (id === "S4" && CollectionRenderer.render) CollectionRenderer.render("scrolls");
    if (id === "S5" && CollectionRenderer.renderLicense) CollectionRenderer.renderLicense();
    if (id === "S6" && CollectionRenderer.renderSettings) CollectionRenderer.renderSettings();
    if (id === "S7") LearningManager.render();
    if (id === "S8") renderGarden();
    const firstButton = byId(id) && byId(id).querySelector("button, input");
    if (firstButton) window.setTimeout(() => {
      if (currentScreen === id && byId("resultOverlay").hidden && byId("menuOverlay").hidden && byId("imeOverlay").hidden) firstButton.focus();
    }, 0);
  }

  function renderGarden() {
    const mount = byId("gardenMount");
    const save = SaveManager.ensure();
    // The teacher can preview a fully grown plant without changing the child's garden.
    function draw(view) {
      byId("gardenPractice").disabled = !view.garden.selected;
      GardenRenderer.render(mount, view, (id) => {
        const plant = GARDEN_DATA.plants.find((item) => item.id === id);
        if (!plant) return;
        if (SaveManager.isTeacherMode()) {
          const garden = { selected: id, growth: { ...view.garden.growth, [id]: plant.stages.length - 1 } };
          draw({ ...save, garden });
        } else {
          SaveManager.selectGardenPlant(id);
          draw(SaveManager.ensure());
        }
        mount.querySelector(`[data-garden-plant="${id}"]`)?.focus();
      });
    }
    draw(save);
  }

  function currentStage() {
    const save = SaveManager.ensure();
    if (SaveManager.isTeacherMode() && teacherStageId) {
      return CURRICULUM_DATA.stages.find((stage) => stage.id === teacherStageId) || CURRICULUM_DATA.stages[0];
    }
    return CURRICULUM_DATA.stages.find((stage) => stage.id === save.currentStage) || CURRICULUM_DATA.stages[0];
  }

  function renderHome() {
    const save = SaveManager.ensure();
    const teacher = SaveManager.isTeacherMode();
    const stage = currentStage();
    const teacherDan = teacherDanTargetId ? RANK_DATA.dans.find((item) => item.id === teacherDanTargetId) : null;
    const battle = GamePreviewData.progress("kanji-jin", save);
    const hero = byId("battleHero");
    const newlyOpen = hero.dataset.locked === "true" && battle.unlocked && !teacher;
    hero.dataset.locked = String(!battle.unlocked);
    hero.classList.toggle("bh-unlock", newlyOpen);
    byId("heroGate").innerHTML = battle.unlocked ? (teacher ? "先生モード・記録なし" : "実戦バトル") : lockIcon() + escapeHtml(battle.unlockLabel);
    byId("heroLink").textContent = battle.unlocked ? "相手をえらぶ ›" : "あそびかたを見る ›";
    const rankLabel = currentRankLabel(save);
    byId("currentRank").textContent = `${save.name} ／ ${rankLabel}`;
    byId("todayTarget").textContent = LearningManager.nextGoal(save, SaveManager.day()).label;
    byId("nextGoal").textContent = teacherDan
      ? `先生モード: ${teacherDan.label}の実戦と三の試し`
      : save.dan !== "none" ? "疾風の術" : `いまの型　${stage.label}「${stage.title}」`;
    byId("trainingButton").innerHTML = teacherDan ? UI_TEXT.menuJissen : UI_TEXT.menuTraining;
    byId("trainingButton").setAttribute("aria-label", teacherDan ? "じっせんのま" : "しゅぎょう");
    byId("examButton").innerHTML = UI_TEXT.menuExam;
    byId("examButton").disabled = false;
    byId("examButton").title = "";
    byId("jissenButton").hidden = !teacher && save.dan === "none";
    byId("jissenButton").innerHTML = UI_TEXT.menuJissen;
    byId("frontierButton").hidden = teacher || stage.id === save.unlockedStage || save.dan !== "none";
    byId("frontierButton").textContent = UI_TEXT.returnFrontier;
    const warning = byId("storageWarning");
    warning.textContent = SaveManager.storageStatus().warning;
    warning.hidden = !warning.textContent;
    renderMap(save, teacherDan ? "" : stage.id);
  }

  function openStageMenu(stageId, options = {}) {
    const save = SaveManager.ensure();
    const teacher = SaveManager.isTeacherMode();
    const stage = CURRICULUM_DATA.stages.find((item) => item.id === stageId) || currentStage();
    if (!SaveManager.stageUnlocked(stage.id, save)) return;
    const cards = (stage.training || []).map((entry, index) => ({
      id: `training-${index}`,
      name: entry.label,
      desc: entry.desc || UI_TEXT.trainingDesc[stage.type === "nyumon" ? "letter" : entry.kind] || "",
      meta: trainingMeta(stage, entry),
      run() {
        closeMenuModal(false);
        TrainingManager.start(stage.id, index);
      }
    }));
    if (stage.type === "kyu") cards.push({
      id: "review", name: CURRICULUM_DATA.review.label, desc: CURRICULUM_DATA.review.desc,
      meta: trainingMeta(stage, { kind: stage.training[stage.training.length - 1].kind, count: CURRICULUM_DATA.review.counts[stage.training[stage.training.length - 1].kind] }),
      run() { closeMenuModal(false); TrainingManager.start(stage.id, "review"); }
    });
    // 「漢字の陣」のけいこは、最初から(どの級からでも)あそべる。ゲージも時間もない。
    if (stage.type === "kyu") cards.push({
      id: "kanji-keiko", name: `${KANJI_BATTLE_DATA.label}「${KANJI_BATTLE_DATA.text.keikoName}」`, desc: KANJI_BATTLE_DATA.text.keikoDesc,
      meta: `${KANJI_BATTLE_DATA.keiko.questions}語 ／ 10〜1級の漢字`,
      run() { KanjiBattleManager.openKeiko(); }
    });
    const examLocked = !teacher && !save.practicedStages.includes(stage.id);
    cards.push({
      id: "exam",
      name: "試しにいどむ",
      desc: UI_TEXT.examDesc,
      meta: examLocked ? UI_TEXT.lockedPractice : stageExamMeta(stage),
      locked: examLocked,
      run() {
        closeMenuModal(false);
        ExamManager.start(stage.id);
      }
    });
    openMenuModal({
      title: `${stage.label} ${stage.title}`,
      cards: options.gardenOnly ? cards.filter((card) => card.id.startsWith("training-")) : cards,
      teacherBadge: teacher
    });
  }

  function openJissenMenu(options = {}) {
    const save = SaveManager.ensure();
    const teacher = SaveManager.isTeacherMode();
    if (!teacher && (!save.dan || save.dan === "none")) return;
    const menus = options.gardenOnly ? RANK_DATA.jissenMenu.filter((menu) => menu.growsGarden) : RANK_DATA.jissenMenu;
    const cards = menus.map((menu) => {
      const unlocked = teacher || danIndex(save.dan) >= danIndex(menu.unlockDan);
      return {
        id: menu.id,
        name: menu.label,
        desc: menu.desc,
        meta: unlocked ? jissenMeta(menu) : `${danLabel(menu.unlockDan)}に昇段するとひらく`,
        locked: !unlocked,
        run() {
          if (menu.kind === "banzuke") {
            openBanzukeCourseMenu();
            return;
          }
          if (menu.kind === "courier") { NinjaGameManager.openCourses(); return; }
          if (menu.kind === "battle") { KanjiBattleManager.open(); return; }
          if (menu.kind === "literature") { LiteratureManager.open(); return; }
          closeMenuModal(false);
          ExamManager.startJissen(menu.id);
        }
      };
    });
    const targetDan = nextDanTarget(save);
    if (!options.gardenOnly && targetDan && targetDan.exam) {
      const locked = !teacher && !save.practicedDans.includes(save.dan);
      cards.push({
        id: "dan-exam",
        name: "三の試し",
        desc: targetDan.exam.desc,
        meta: locked ? UI_TEXT.lockedPractice : danExamMeta(targetDan.exam),
        locked,
        run() {
          closeMenuModal(false);
          ExamManager.startDanExam(targetDan.id);
        }
      });
    }
    openMenuModal({ title: "実戦の間", cards, focusCard: options.focusCard, teacherBadge: teacher });
  }

  function openBanzukeCourseMenu() {
    const save = SaveManager.ensure();
    const teacher = SaveManager.isTeacherMode();
    const bestByCourse = save.best && save.best.banzuke ? save.best.banzuke : {};
    const cards = RANK_DATA.banzuke.courses.map((course) => {
      const unlocked = teacher || danIndex(save.dan) >= danIndex(course.dan);
      const best = bestByCourse[course.id];
      return {
        id: course.id,
        name: course.label,
        desc: course.desc,
        meta: unlocked
          ? best ? `じこベスト ${best.score} ／ ${best.tier}` : UI_TEXT.noBanzukeRecord
          : `${danLabel(course.dan)}に昇段するとひらく`,
        locked: !unlocked,
        badgeHtml: best ? tierBadgeHtml(best.tier) : "",
        run() {
          closeMenuModal(false);
          ExamManager.startBanzukeCourse(course.id);
        }
      };
    });
    openMenuModal({
      title: "疾風番付 ── 道をえらぶ",
      cards,
      teacherBadge: teacher,
      back: { label: "もどる", run: openJissenMenu }
    });
  }

  function openMenuModal(options) {
    GamePreview.close();
    const overlay = byId("menuOverlay");
    const mount = byId("menuModalMount");
    if (!overlay || !mount) return;
    const previousFocus = menuState ? menuState.previousFocus : document.activeElement;
    const actionMap = {};
    const cardsHtml = options.cards.map((card) => {
      // Locked portraits never load the full artwork, including in the preview.
      const portrait = !card.portrait ? "" : card.portrait === "niji-hoo" && !card.locked
        ? `<span class="kb-portrait">${KanjiEnemyArt(card.portrait)}</span>` : card.locked
        ? `<span class="kb-portrait kb-shadow" aria-hidden="true">${KanjiEnemyArt(card.portrait)}</span>`
        : `<span class="kb-portrait" aria-hidden="true"><img alt="" src="assets/enemies/${escapeHtml(card.portrait)}.webp"></span>`;
      // Only known games offer previews. Exam and replay locks remain inert.
      if ((card.locked || card.sample) && GamePreviewData.game(card.id)) {
        const p = GamePreviewData.progress(card.id, SaveManager.ensure());
        actionMap[card.id] = () => GamePreview.open(card.id, mount.querySelector('[data-menu-card="' + card.id + '"]'));
        return `<button type="button" class="menu-card gp-card" data-menu-card="${escapeHtml(card.id)}"
          data-preview-locked="${!p.unlocked}" aria-haspopup="dialog">
          ${portrait}<span class="menu-card-main">
            <strong class="menu-card-title">${p.unlocked ? "" : lockIcon()}${escapeHtml(p.displayName)}</strong>
            <span><b class="gp-badge">${p.unlockLabel}</b></span>
            <span class="gp-progress">${p.progressText}</span>
            <span class="gp-link">あそびかたを見る ›</span>
          </span></button>`;
      }
      actionMap[card.id] = card.locked ? null : card.run;
      return `<button type="button" class="menu-card ${card.locked ? "locked" : ""}" data-menu-card="${escapeHtml(card.id)}" aria-disabled="${card.locked ? "true" : "false"}">
        ${portrait}<span class="menu-card-main">
          <strong class="menu-card-title">${card.locked ? `${lockIcon()}<span class="visually-hidden">ロック中</span>` : ""}${escapeHtml(card.name)}</strong>
          <span class="menu-card-desc">${escapeHtml(card.desc || "")}</span>
          <span class="menu-card-meta">${escapeHtml(card.meta || "")}</span>
          ${card.progressHtml || ""}
        </span>
        ${card.badgeHtml ? `<span class="menu-card-badge">${card.badgeHtml}</span>` : ""}
      </button>`;
    }).join("");
    mount.innerHTML = `<div class="menu-modal-head">
        <h2 id="menuModalTitle">${escapeHtml(options.title)}</h2>
        <div class="menu-modal-tools">
          ${options.teacherBadge ? '<span class="teacher-badge">先生モード</span>' : ""}
          ${options.back ? `<button type="button" class="menu-back" data-menu-back>${escapeHtml(options.back.label)}</button>` : ""}
        </div>
      </div>
      ${options.readingGoal ? `<div class="reading-goal">${escapeHtml(options.readingGoal)}</div>` : ""}
      ${options.pace ? `<fieldset class="kb-pace"><legend>まあい</legend>
        <label><input type="radio" name="battlePace" value="normal" ${options.pace === "normal" ? "checked" : ""}>ふつう</label>
        <label><input type="radio" name="battlePace" value="slow" ${options.pace === "slow" ? "checked" : ""}>ゆったり</label>
        <small>ゆったりは、てきの こうげきが おそいよ。</small></fieldset>` : ""}
      <div class="menu-card-list${options.gallery ? " gp-list" : ""}">${cardsHtml}</div>${options.footerHtml || ""}`;
    if (options.pace) mount.querySelector(".kb-pace").onchange = event => {
      SaveManager.setSetting("battlePace",event.target.value);
    };
    menuState = { overlay, mount, previousFocus, actionMap, back: options.back || null };
    overlay.hidden = false;
    overlay.onclick = (event) => {
      if (event.target === overlay) closeMenuModal(true);
    };
    mount.querySelectorAll("[data-menu-card]").forEach((button) => {
      button.addEventListener("click", () => runMenuAction(button.dataset.menuCard));
    });
    const backButton = mount.querySelector("[data-menu-back]");
    if (backButton) backButton.addEventListener("click", () => options.back.run());
    wireMenuKeyboard();
    const firstCard = (options.focusCard && mount.querySelector('[data-menu-card="' + options.focusCard + '"]'))
      || mount.querySelector("[data-menu-card]");
    if (firstCard) window.setTimeout(() => { if (firstCard.isConnected && !GamePreview.isOpen()) firstCard.focus(); }, 0);
  }

  function closeMenuModal(restoreFocus) {
    GamePreview.close();
    if (!menuState) return;
    const previousFocus = menuState.previousFocus;
    menuState.overlay.hidden = true;
    menuState.mount.innerHTML = "";
    menuState = null;
    if (restoreFocus !== false && previousFocus && previousFocus.focus) previousFocus.focus();
  }

  function runMenuAction(id) {
    if (!menuState) return;
    const action = menuState.actionMap[id];
    if (action) action();
  }

  function wireMenuKeyboard() {
    if (menuKeyListenerReady) return;
    menuKeyListenerReady = true;
    document.addEventListener("keydown", (event) => {
      if (!menuState || menuState.overlay.hidden) return;
      if (GamePreview.isOpen()) {
        if (event.key === "Escape") {
          event.preventDefault();
          GamePreview.close();
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeMenuModal(true);
        return;
      }
      if (event.target.matches?.("input[name=battlePace]") && event.key.startsWith("Arrow")) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveMenuFocus(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (event.key === "Enter" && document.activeElement && document.activeElement.matches("[data-menu-card]")) {
        event.preventDefault();
        runMenuAction(document.activeElement.dataset.menuCard);
        return;
      }
      if (event.key === "Tab") trapMenuFocus(event);
    }, true);
  }

  function moveMenuFocus(direction) {
    if (!menuState) return;
    const cards = Array.from(menuState.mount.querySelectorAll("[data-menu-card]"));
    if (!cards.length) return;
    const currentIndex = cards.indexOf(document.activeElement);
    const nextIndex = currentIndex < 0 ? 0 : (currentIndex + direction + cards.length) % cards.length;
    cards[nextIndex].focus();
  }

  function trapMenuFocus(event) {
    if (!menuState) return;
    const focusable = Array.from(menuState.mount.querySelectorAll("button:not([disabled])"));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function trainingMeta(stage, entry) {
    const unit = entry.kind === "sentence" ? "文" : entry.kind === "word" ? "語" : "こ";
    const level = stage.type === "nyumon" ? 3 : stage.guideLevelTraining;
    return `${entry.count}${unit} ／ ${guideLabel(level)}`;
  }

  function stageExamMeta(stage) {
    return `せいかくりつ ${Math.round(stage.exam.accuracy * 100)}％いじょう ／ ${guideLabel(stage.guideLevelExam)}`;
  }

  function guideLabel(level) {
    return UI_TEXT.guideLevel[level] || UI_TEXT.guideLevel[0];
  }

  function jissenMeta(menu) {
    if (menu.kind === "literature") return UI_TEXT.literature.catalog;
    if (menu.kind === "courier") return `${GAME_DATA.courses.length}${UI_TEXT.courier.courses}`;
    if (menu.kind === "battle") return `${KANJI_BATTLE_DATA.enemies.length}体の敵 ／ けいこあり`;
    if (menu.kind === "banzuke") return `${RANK_DATA.banzuke.seconds}びょう ／ ${RANK_DATA.banzuke.courses.length}つの道`;
    if (menu.seconds) return `${menu.seconds}びょう`;
    if (menu.items) return `${menu.items}語`;
    return "";
  }

  function danExamMeta(exam) {
    return `正確率${Math.round(exam.kata.accuracy * 100)}％ ／ ${exam.jissen.kpm}打/分`;
  }

  function nextDanTarget(save) {
    if (SaveManager.isTeacherMode() && teacherDanTargetId) {
      const targetId = teacherDanTargetId === "genin" ? "chunin" : teacherDanTargetId;
      return RANK_DATA.dans.find((item) => item.id === targetId && item.exam);
    }
    const currentIndex = Math.max(1, SaveManager.DAN_ORDER.indexOf(save.dan || "genin"));
    const nextId = SaveManager.DAN_ORDER[currentIndex + 1];
    return RANK_DATA.dans.find((item) => item.id === nextId && item.exam);
  }

  function danIndex(id) {
    return Math.max(0, SaveManager.DAN_ORDER.indexOf(id || "none"));
  }

  function danLabel(id) {
    const dan = RANK_DATA.dans.find((item) => item.id === id);
    return dan ? dan.label : id;
  }

  function tierBadgeHtml(tier) {
    return `<span class="menu-tier ${tierClass(tier)}" title="${escapeHtml(tier)}"><span class="tier-badge">${SVG_ICONS.tierBadge()}</span><span>${escapeHtml(tier)}</span></span>`;
  }

  function tierClass(tier) {
    return { 銅: "tier-copper", 銀: "tier-silver", 金: "tier-gold", 白金: "tier-platinum", 月光: "tier-gekko" }[tier] || "tier-none";
  }

  function lockIcon() {
    return `<svg class="menu-lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="5" y="10" width="14" height="10" rx="2"/></svg>`;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function renderMap(save, currentStageId) {
    const map = byId("mapMount");
    if (!map) return;
    const teacher = SaveManager.isTeacherMode();
    const stageNodes = CURRICULUM_DATA.stages.map((stage) => {
      const cleared = save.clearedStages.includes(stage.id);
      const current = stage.id === currentStageId;
      const normallyAvailable = SaveManager.stageUnlocked(stage.id, Object.assign({}, save, { settings: Object.assign({}, save.settings, { teacherMode: false }) }));
      const available = teacher || normallyAvailable;
      return { type: stage.type, html: `<button class="map-node ${cleared ? "cleared" : ""} ${current ? "current" : ""} ${teacher && !normallyAvailable ? "teacher-open" : ""}" data-stage-id="${stage.id}" ${available ? "" : "disabled"}>
        <span class="node-icon">${current ? SVG_ICONS.lantern() : stage.type === "nyumon" ? SVG_ICONS.torii() : SVG_ICONS.scroll(stage.jutsu[0] || "stage", !cleared)}</span>
        <span><b>${stage.label}</b><small>${stage.title}</small></span>
      </button>` };
    });
    const newlyRevealed = [];
    const danNodes = RANK_DATA.dans.map((dan, danPosition) => {
      const active = teacher ? teacherDanTargetId === dan.id : save.dan === dan.id;
      const reached = SaveManager.DAN_ORDER.indexOf(save.dan) >= SaveManager.DAN_ORDER.indexOf(dan.id);
      const previousDan = SaveManager.DAN_ORDER[SaveManager.DAN_ORDER.indexOf(dan.id) - 1];
      const secretRevealed = !dan.secret || teacher || danIndex(save.dan) >= danIndex(previousDan);
      const sizeClass = danPosition < 2 ? "dan-lower" : "dan-upper";
      if (!secretRevealed) {
        const hidden = `<div class="map-node dan dan-upper secret-dan" data-secret-dan="${dan.id}">
          <span class="node-icon">${SVG_ICONS.shadowNode()}</span>
          <span class="dan-copy"><b>${UI_TEXT.secretDan.hiddenName}</b><small>${UI_TEXT.secretDan.hiddenDesc}</small></span>
        </div>`;
        return { id: dan.id, html: hidden };
      }
      const firstReveal = dan.secret && !teacher && !revealedSecretDans.has(dan.id);
      if (firstReveal) {
        revealedSecretDans.add(dan.id);
        newlyRevealed.push(dan.id);
      }
      const className = `map-node dan ${sizeClass} ${reached ? "cleared" : ""} ${active ? "current" : ""} ${teacher && !reached ? "teacher-open" : ""} ${firstReveal ? "secret-reveal" : ""}`;
      const upper = danPosition >= 2;
      const icon = active ? SVG_ICONS.lantern() : SVG_ICONS.torii(upper ? "currentColor" : undefined);
      const iconClass = upper && !active ? " rank-icon" : "";
      const jissen = dan.exam && dan.exam.jissen;
      const meta = upper && jissen
        ? `<small class="dan-rank-meta">${UI_TEXT.danMeta.exam} ／ ${jissen.kpm}${UI_TEXT.danMeta.kpmUnit}・${Math.round(jissen.accuracy * 100)}%</small>`
        : "";
      const watermark = upper
        ? `<span class="rank-watermark">${SVG_ICONS.rankWatermark(dan.id === "kage" ? "moon" : "shuriken")}</span>`
        : "";
      const content = `<span class="node-icon${iconClass}">${icon}</span><span class="dan-copy"><b>${dan.label}</b><small>${dan.flavor}</small></span>${meta}${watermark}`;
      return { id: dan.id, html: teacher || reached
        ? `<button type="button" class="${className}" data-accent="${dan.mapAccent}" data-dan-id="${dan.id}">${content}</button>`
        : `<div class="${className}" data-accent="${dan.mapAccent}">${content}</div>` };
    });
    const nyumonHtml = stageNodes.filter((node) => node.type === "nyumon").map((node) => node.html).join("");
    const kyuHtml = stageNodes.filter((node) => node.type === "kyu").map((node) => node.html).join("");
    const lowerDanHtml = danNodes.slice(0, 2).map((node) => node.html).join("");
    const upperDanHtml = danNodes.slice(2).map((node) => node.html).join("");
    map.innerHTML = `<section class="map-section">
        <h3 class="map-section-title">入門の巻</h3>
        <div class="map-path cols-4">${nyumonHtml}</div>
      </section>
      <section class="map-section">
        <h3 class="map-section-title">型の修行</h3>
        <div class="map-path cols-4">${kyuHtml}</div>
      </section>
      <section class="map-section">
        <h3 class="map-section-title">実戦の修行</h3>
        <div class="map-path cols-2">${lowerDanHtml}</div>
        <div class="map-path cols-1">${upperDanHtml}</div>
      </section>`;
    if (newlyRevealed.length && globalThis.AchievementManager && AchievementManager.toast) {
      window.setTimeout(() => AchievementManager.toast(UI_TEXT.secretDan.revealToast), 0);
    }
    map.querySelectorAll("[data-stage-id]").forEach((button) => {
      button.addEventListener("click", () => {
        if (SaveManager.isTeacherMode()) {
          teacherStageId = button.dataset.stageId;
          teacherDanTargetId = "";
        } else {
          SaveManager.update((saveData) => { saveData.currentStage = button.dataset.stageId; });
        }
        renderHome();
        const returnButton = map.querySelector(`[data-stage-id="${button.dataset.stageId}"]`);
        if (returnButton) returnButton.focus();
        openStageMenu(button.dataset.stageId);
      });
    });
    map.querySelectorAll("[data-dan-id]").forEach((button) => {
      button.addEventListener("click", () => {
        if (SaveManager.isTeacherMode()) {
          teacherStageId = "";
          teacherDanTargetId = button.dataset.danId;
          renderHome();
          const returnButton = map.querySelector(`[data-dan-id="${button.dataset.danId}"]`);
          if (returnButton) returnButton.focus();
        }
        openJissenMenu();
      });
    });
  }

  function currentRankLabel(save) {
    if (save.dan && save.dan !== "none") {
      const dan = RANK_DATA.dans.find((item) => item.id === save.dan);
      return dan ? dan.label : "下忍";
    }
    const stage = CURRICULUM_DATA.stages.find((item) => item.id === save.unlockedStage) || currentStage();
    return stage.label;
  }

  function applyTheme() {
    const save = SaveManager.load();
    document.body.dataset.theme = save && save.settings && save.settings.display === "light" ? "light" : "night";
    const teacher = !!(save && save.settings && save.settings.teacherMode);
    document.body.dataset.teacherMode = teacher ? "true" : "false";
    const settings = save && save.settings || {};
    document.body.dataset.textSize = settings.textSize || "normal";
    document.body.dataset.lineSpacing = settings.lineSpacing || "normal";
    document.body.dataset.reduceMotion = settings.reduceMotion ? "true" : "false";
    if (!teacher) {
      teacherStageId = "";
      teacherDanTargetId = "";
    }
  }

  document.addEventListener("DOMContentLoaded", init);

  return {
    startNew,
    handleStart,
    showScreen,
    renderHome,
    currentStage,
    selectedStageId() { return currentStage().id; },
    openStageMenu,
    openJissenMenu,
    openBanzukeCourseMenu,
    openMenuModal,
    closeMenuModal,
    applyTheme,
    currentScreen() { return currentScreen; }
  };
})();
