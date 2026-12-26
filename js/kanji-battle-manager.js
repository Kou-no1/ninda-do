// 漢字の読みバトル「漢字の陣」: メニュー・TrainingManager との接続・KanjiBattleView の呼び出し。
// 計算は KanjiBattleEngine(純粋)、語の選びと苦手の記録は KanjiBattleWords に任せ、ここは時計・画面・保存をつなぐ。
// 画面は Astra の globalThis.KanjiBattleView が描く。まだ置かれていないときは、このファイルの簡易ビューで遊べる。
const KanjiBattleManager = globalThis.KanjiBattleManager = (function () {
  "use strict";

  const TICK_MS = 100;
  const MAX_TICK_MS = 500;       // 裏のタブから戻ったときなど、時計が飛んでも一度にすすめすぎない
  const END_DELAY_MS = 1100;     // たおした・やられた演出を見せてから結果を出す
  let run = null;
  let runCounter = 0;

  const data = () => KANJI_BATTLE_DATA;
  const byId = (id) => document.getElementById(id);
  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const danIndex = (id) => SaveManager.DAN_ORDER.indexOf(id || "none");

  function battleUnlocked(save) {
    return SaveManager.isTeacherMode(save) || danIndex(save.dan) >= danIndex(data().unlockDan);
  }

  function today() {
    const [year, month, day] = SaveManager.day().split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  // ---- ビュー(Astra の KanjiBattleView。なければ簡易ビュー)-------------------------------------
  const FallbackView = {
    nodes: null, handler: null,
    mount(root, options) {
      this.handler = options && options.onHintChange;
      root.innerHTML = `<div class="battle-fallback" style="text-align:center;padding:1rem">
        <p data-n="hud"></p><p data-n="enemy"></p><progress data-n="hp" max="1" value="1"></progress>
        <p data-n="kanji" style="font-size:3rem;margin:.5rem 0"></p><p data-n="reading" style="min-height:1.5em"></p>
        <p data-n="romaji" style="min-height:1.5em"></p><p data-n="notice" role="status" style="min-height:1.5em"></p>
        <button type="button" data-n="hint"></button></div>`;
      this.nodes = Object.fromEntries(Array.from(root.querySelectorAll("[data-n]")).map((node) => [node.dataset.n, node]));
      this.nodes.hint.addEventListener("click", () => { if (this.handler) this.handler(!this.open); });
    },
    render(props) {
      const n = this.nodes; if (!n) return;
      this.open = props.hint.hintOpen;
      n.hud.textContent = `${props.hud.stageName} ／ ライフ ${props.hud.playerHp}/${props.hud.playerMaxHp} ／ スコア ${props.hud.score} ／ れんげき ${props.hud.combo}`
        + (props.hud.remainingSeconds === null ? "" : ` ／ のこり ${props.hud.remainingSeconds}秒`);
      n.enemy.textContent = `${props.enemy.enemyName} ${props.enemy.enemyHp}/${props.enemy.enemyMaxHp}`;
      n.hp.max = props.enemy.enemyMaxHp; n.hp.value = props.enemy.enemyHp;
      n.kanji.textContent = props.prompt.currentKanji;
      n.reading.textContent = props.prompt.reading ? props.prompt.kanaUnits.join(" ") : "";
      n.romaji.textContent = props.prompt.typedRomaji + (props.prompt.remainingRomaji ? ` ${props.prompt.remainingRomaji}` : "");
      n.notice.textContent = props.hint.notice || (props.guide.rescue ? `つぎは「${props.guide.expectedKeys.join(" / ")}」` : "");
      n.hint.textContent = props.hint.hintOpen ? "ヒントをとじる" : data().text.hint;
      n.hint.disabled = !props.hint.canHint;
      this.renderClock(props.clock);
    },
    renderClock(clock) {
      if (!this.nodes) return;
      this.nodes.hud.dataset.attack = clock.hidden ? "" : String(clock.attackRemainingMs);
    },
    play() {},
    unmount() { this.nodes = null; this.handler = null; }
  };

  function currentView() {
    const view = globalThis.KanjiBattleView;
    return view && typeof view.mount === "function" && typeof view.render === "function" ? view : FallbackView;
  }

  function callView(name, argument) {
    if (!run || !run.view || typeof run.view[name] !== "function") return;
    try { run.view[name](argument); } catch (error) { console.warn(`KanjiBattleView.${name} failed`, error); }
  }

  function play(events) {
    for (const event of events || []) {
      callView("play", Object.assign({ runId: run.runId, seq: ++run.seq }, event));
      if (event.type === "comboStep" && globalThis.AudioManager && AudioManager.shuriken && event.shurikenCount > 0 && event.combo % data().combo.shurikenEvery === 0) AudioManager.shuriken();
      if (event.type === "playerHit" && globalThis.AudioManager && AudioManager.miss) AudioManager.miss();
    }
  }

  // 画面に最新の状態を反映してから演出(play)を送る。View は questionId がちがう演出を捨てるので、順序が大事。
  function apply(thisRun, events) {
    if (run !== thisRun) return;
    render(thisRun.state);
    play(events);
  }

  function sessionInfo(state) {
    const session = state && state.session;
    if (!session) return { typed: "", rest: "", unitIndex: 0, expectedKeys: [], isDone: false };
    const display = session.displayRomaji();
    return { typed: display.typed, rest: display.rest, unitIndex: session.progress().unitIndex, expectedKeys: session.nextExpectedKeys(), isDone: session.isDone() };
  }

  function props(state) {
    const save = run.snapshot;
    return KanjiBattleEngine.buildViewProps(run.battle, {
      runId: run.runId, reducedMotion: save.settings.reduceMotion, teacherMode: SaveManager.isTeacherMode(save),
      fingerSymbols: save.settings.fingerSymbols, remainingSeconds: state ? state.remaining : undefined, session: sessionInfo(state)
    });
  }

  function render(state) {
    if (!run || !state || state.complete) return;
    callView("render", props(state));
  }

  // ---- 実行 -----------------------------------------------------------------------------------------
  function begin(mode, options = {}) {
    const save = SaveManager.ensure();
    if (mode === "battle" && !battleUnlocked(save)) return;
    const enemy = mode === "battle" ? data().opponents().find((item) => item.id === options.enemyId) : null;
    if (mode === "battle" && (!enemy || !data().enemyGate(enemy,save).unlocked)) return;
    const grades = mode === "keiko" ? (options.grades && options.grades.length ? options.grades : data().keiko.grades) : enemy.grades;
    const pool = KanjiBattleWords.poolForGrades(grades);
    if (!pool.length) return;
    if (globalThis.ExamManager) ExamManager.cancel();
    if (run) cancel(run);                      // 「もういちど」などで前の戦いが残っているとき、画面と時計をかたづける
    if (globalThis.NindaApp) { NindaApp.closeMenuModal(false); NindaApp.showScreen("S2"); }
    const rng = KanjiBattleWords.mulberry32(Math.floor(Math.random() * 4294967296));
    const date = today();
    const questions = mode === "keiko" ? data().keiko.questions : 0;
    const snapshot = SaveManager.ensure();
    const history = KanjiBattleWords.historyOf(snapshot.battle, date);
    const seen = new Set();
    const pick = (count) => {
      const items = KanjiBattleWords.pickQuestions(pool, snapshot.battle.weak, count, { rng, history, exclude: seen });
      items.forEach((item) => seen.add(item.id));
      return items;
    };
    const paced = data().paced(enemy, SaveManager.battlePace(save));
    const battle = KanjiBattleEngine.createBattle({ mode, enemy:paced.enemy, config:paced.config, questions: questions || undefined });
    const label = mode === "keiko" ? `${data().label} ${data().text.keikoName}` : `${data().label} ${battle.enemy.name}`;
    // けいこは語数ちょうどだと、最後の語のあと(演出のまえ)にランナーが終わってしまうので、予備を2つ足す。
    const items = pick(mode === "keiko" ? questions + 2 : data().battle.questionsPerPick);
    run = { slow:paced.slow, snapshot, shown: [], runId: `kanji-${Date.now().toString(36)}-${++runCounter}`, seq: 0, mode, enemyId: enemy ? enemy.id : "", grades, battle,
      view: currentView(), state: null, ticker: 0, lastTick: 0, endTimer: 0, ending: false, recorded: false, date };
    const thisRun = run;
    TrainingManager.startRunner({
      screen: "S2", stageId: data().stageId, recordId: data().id, purpose: "battle", presentation: "battle",
      title: label, items, mode: "training", guideLevel: 0,
      seconds: mode === "battle" ? paced.config.battle.limitSeconds : 0,
      advice: false, trackTyping: false, rescue: false,
      resultContextAction: {
        id: "opponents", label: "敵を選ぶ",
        run() {
          TrainingManager.stop(true);
          open(thisRun.focusCard);
        }
      },
      refillItems: () => pick(20),
      retry: () => begin(mode, options),
      onStart(state) {
        thisRun.state = state;
        const mount = byId("battleMount");
        if (!mount) return;
        mount.hidden = false;
        try { thisRun.view.mount(mount, { onHintChange: (open) => onHint(thisRun, open) }); } catch (error) { console.warn("KanjiBattleView.mount failed", error); }
        thisRun.lastTick = performance.now();
        thisRun.ticker = window.setInterval(() => onTick(thisRun), TICK_MS);
      },
      onItemStart(item, state) {
        if (run !== thisRun || thisRun.ending) return;
        thisRun.shown.push(item.id);
        state.guideLevel = 0;
        apply(thisRun, KanjiBattleEngine.startQuestion(thisRun.battle, item));
      },
      renderPrompt(item, state) { if (run === thisRun) render(state); },
      onKey(event, state) {
        if (run !== thisRun) return;
        apply(thisRun, KanjiBattleEngine.onKey(thisRun.battle, { correct: event.correct, key: event.key, kana: event.kana, unitIndex: event.unitIndex, wordDone: state.session.isDone() }));
        afterEngine(thisRun);
      },
      onItemComplete(item, state) {
        if (run !== thisRun) return;
        const done = KanjiBattleEngine.completeQuestion(thisRun.battle);
        apply(thisRun, done.events);
        if (done.defeated) scheduleEnd(thisRun);
      },
      onComplete(summary, state) { if (run === thisRun) complete(thisRun, state); },
      onCancel() { if (run === thisRun) cancel(thisRun); },
      renderResult(summary, state) { return resultHtml(thisRun, state); }
    });
  }

  function onHint(thisRun, open) {
    if (run !== thisRun || !thisRun.state || thisRun.state.complete) return;
    KanjiBattleEngine.setHint(thisRun.battle, open);
    const q = thisRun.battle.question;
    const level = q && (q.hintOpen || q.revealed) ? 1 : 0;
    thisRun.state.guideLevel = level;
    if (thisRun.state.session) thisRun.state.session.setContext({ guideLevel: level });
    render(thisRun.state);
  }

  function onTick(thisRun) {
    if (run !== thisRun || !thisRun.state || thisRun.state.complete) return;
    const now = performance.now();
    const dt = Math.min(MAX_TICK_MS, Math.max(0, now - thisRun.lastTick));
    thisRun.lastTick = now;
    const paused = !!thisRun.state.paused;
    if (paused !== thisRun.battle.paused && !thisRun.ending) { KanjiBattleEngine.setPaused(thisRun.battle, paused); render(thisRun.state); }
    const events = KanjiBattleEngine.tick(thisRun.battle, dt);
    if (events.length) { apply(thisRun, events); afterEngine(thisRun); }
    else callView("renderClock", Object.assign(KanjiBattleEngine.clockOf(thisRun.battle),
      { remainingSeconds: thisRun.battle.mode === "battle" && Number.isFinite(thisRun.state.remaining) ? thisRun.state.remaining : null }));   // 実戦の残り時間は毎回ここで更新する
  }

  // ライフ0など、エンジンが終わりと決めたとき、演出のあとで結果を出す。
  function afterEngine(thisRun) {
    if (thisRun.battle.outcome === "lost") scheduleEnd(thisRun);
  }

  function scheduleEnd(thisRun) {
    if (thisRun.ending) return;
    thisRun.ending = true;
    TrainingManager.setPaused(true);          // 演出のあいだ、打鍵と時間を止める
    render(thisRun.state);
    const delay = SaveManager.ensure().settings.reduceMotion ? 300 : END_DELAY_MS;
    thisRun.endTimer = window.setTimeout(() => {
      if (run !== thisRun) return;
      KanjiBattleEngine.settle(thisRun.battle);
      TrainingManager.setPaused(false);
      TrainingManager.finish();
    }, delay);
  }

  function summaryOf(thisRun, state) {
    const battle = thisRun.battle;
    if (!battle.outcome) {
      if (battle.phase === "waveClear") KanjiBattleEngine.settle(battle);
      else if (battle.mode === "battle" && state && state.remaining <= 0) KanjiBattleEngine.finish(battle, "lost", "time");
      else KanjiBattleEngine.finish(battle, battle.mode === "keiko" && battle.enemy.hp <= 0 ? "won" : "aborted");
    }
    return KanjiBattleEngine.summary(battle);
  }

  // 結果を保存する。出題履歴と苦手語を記録し、先生モード(SaveManager.update が書かない)では何も残さない。
  function record(thisRun, summary) {
    if (thisRun.recorded) return;
    thisRun.recorded = true;
    if (!thisRun.shown.length || SaveManager.isTeacherMode(thisRun.snapshot)) return;
    SaveManager.update((save) => {
      const battle = save.battle;
      const q = thisRun.battle.question;
      const unfinished = q && thisRun.shown.length > summary.results.length &&
        (summary.unfinished || q.assisted || q.hintUsed || q.attacked) ? q.id : null;
      Object.assign(battle, KanjiBattleWords.remember(battle, thisRun.shown, summary.results, unfinished));
      battle.weak = KanjiBattleWords.recordResults(battle.weak, summary.results.map((entry) => ({ id: entry.id, read: entry.read })), thisRun.date);
      if (thisRun.mode === "battle" && summary.outcome !== "aborted" && (summary.results.length || summary.outcome === "won")) {   // 途中でやめたときは、最高スコアも図鑑も動かさない
        if (!thisRun.slow) battle.best[thisRun.enemyId] = Math.max(battle.best[thisRun.enemyId] || 0, summary.score);
        if (summary.outcome === "won") {
          const id = thisRun.enemyId;
          const before = KanjiBattleWords.victories(battle,id);
          battle.wins ||= {};
          battle.wins[id] = {count: Math.min(Number.MAX_SAFE_INTEGER, before.count + 1), atLeast: before.atLeast};
          if (!battle.book.includes(id)) battle.book.push(id);
        }
      }
    });
  }

  function cleanup(thisRun) {
    window.clearInterval(thisRun.ticker);
    window.clearTimeout(thisRun.endTimer);
    thisRun.ticker = 0;
    if (thisRun.view && typeof thisRun.view.unmount === "function") {
      try { thisRun.view.unmount(); } catch (error) { console.warn("KanjiBattleView.unmount failed", error); }
    }
    thisRun.view = null;
  }

  function complete(thisRun, state) {
    window.clearInterval(thisRun.ticker);
    window.clearTimeout(thisRun.endTimer);
    thisRun.summary = summaryOf(thisRun, state);
    state.rewardBattle = thisRun.summary;
    callView("render", props(Object.assign({}, state, { complete: false })));
    record(thisRun, thisRun.summary);
  }

  function cancel(thisRun) {
    if (!thisRun.recorded && thisRun.shown.length) {
      if (!thisRun.battle.outcome) KanjiBattleEngine.finish(thisRun.battle, "aborted");
      record(thisRun, KanjiBattleEngine.summary(thisRun.battle));
    }
    cleanup(thisRun);
    if (run === thisRun) run = null;
  }

  function winLabel(battle, id) {
    const {count, atLeast, seal, next} = KanjiBattleWords.victories(battle, id);
    const badge = seal ? `<b class="kb-medal ${seal.color}">${seal.label}</b>` : "";
    const goal = next ? `<span>あと${next.at-count}勝で${next.label}の印</span>` : "";
    return `<span class="kb-wins">${badge}<b>撃破 ${count}回${atLeast ? "以上" : ""}</b>${goal}</span>`;
  }

  function blossom(count) {
    const petal = '<path d="M0 1Q-8-5-3-11L0-9L3-11Q8-5 0 1"/>';
    return `<span class="kb-blossoms"><svg viewBox="-13 -13 26 26" width="18" height="18" aria-hidden="true" fill="currentColor">
      ${[0,72,144,216,288].map(a=>`<g transform="rotate(${a})">${petal}</g>`).join("")}
      <circle r="2" fill="#ffe09b"/></svg>桜印 ${count}こ</span>`;
  }

  function readingLabel(progress, singleGrade) {
    const {read, total, flowers, complete} = progress;
    const left = total - read;
    const goal = left <= 10 - read%10 ? `あと${left}語で制覇` : `あと${10-read%10}語で桜印`;
    const award = complete ? '<b class="kb-conquer">制覇</b>' :
      singleGrade ? `<span>${goal}</span>` : left <= 10 ? `<span>あと${left}語で制覇</span>` : "";
    return `<span class="kb-reading">
      <span class="kb-reading-line"><b>自力で読めた <span class="kb-frac">${read} / ${total}語</span></b>${singleGrade ? blossom(flowers) : ""}${award}</span>
      <span class="kb-track" aria-hidden="true"><span style="width:${total ? read/total*100 : 0}%"></span></span>

    </span>`;
  }

  function growthHtml(thisRun, summary) {
    if (SaveManager.isTeacherMode(thisRun.snapshot) || summary.outcome === "aborted") return "";
    const saved = SaveManager.ensure().battle;
    const measure = battle => KanjiBattleWords.progressForGrades(KanjiBattleWords.historyOf(battle), thisRun.grades);
    const before = measure(thisRun.snapshot.battle);
    const now = measure(saved);
    const gains = [];
    const title = data().readingTitle(saved).title;
    if (title && title !== "漢字神" && title !== data().readingTitle(thisRun.snapshot.battle).title) {
      gains.push("称号「"+title+"」を手に入れた！");
    }
    const old = data().honors(thisRun.snapshot.battle), earned = data().honors(saved);
    if (!old.outfit && earned.outfit) { gains.push("八葉の衣装を手に入れた！"); thisRun.focusCard="hachiyo"; }
    if (!old.secret && earned.secret) { gains.push("虹の鳳凰があらわれた！"); thisRun.focusCard=data().special.id; }
    if (!data().mastered(thisRun.snapshot.battle) && data().mastered(saved)) {
      gains.push("漢字神の免状を手に入れた！"); thisRun.focusCard="kanji-certificate";
    }
    if (now.read > before.read) gains.push(`新しく読めた！ ＋${now.read-before.read}語`);
    if (now.flowers > before.flowers) gains.push(`桜印 ＋${now.flowers-before.flowers}こ`);
    for (const grade of now.completeGrades) {
      if (!before.completeGrades.includes(grade)) gains.push(`${data().gradeLabel(grade)} 制覇！`);
    }
    if (now.complete && !before.complete && thisRun.grades.length > 1) gains.push("全語制覇！");
    const win = thisRun.mode === "battle" && summary.outcome === "won" ? winLabel(saved,thisRun.enemyId) : "";
    const label = thisRun.grades.length === data().keiko.grades.length ? "全級" : thisRun.grades.map(g=>data().gradeLabel(g)).join("〜");
    return `<div class="kb-growth" role="status">
      ${win}${gains.length ? `<strong>${gains.map(message => `<span>${esc(message)}</span>`).join(" ")}</strong>` : ""}
      <span class="kb-range">${label}</span>${readingLabel(now,thisRun.grades.length === 1)}
    </div>`;
  }

  function resultHtml(thisRun, state) {
    const text = data().text;
    const summary = thisRun.summary || summaryOf(thisRun, state);
    const readCount = summary.results.filter((entry) => entry.read).length;
    const title = summary.mode === "keiko" ? text.keikoDone : summary.outcome === "won" ? text.won : summary.reason === "time" ? text.lostTime : text.lost;
    const unread = [...new Map(summary.unread.map(entry=>[entry.id || entry.word,entry])).values()].map((entry) => `<li>${esc(entry.word)}<small> — ${esc(entry.reading)}</small></li>`).join("");
    return `<h2>${esc(title)}</h2>
      <div class="battle-result">
        <p class="battle-result-enemy">${esc(summary.enemyName)}${thisRun.slow ? "　ゆったり（ベストはそのまま）" : ""}</p>
        ${growthHtml(thisRun, summary)}
        <div class="result-summary-grid">
          <div><span>読めた語</span><strong>${readCount} / ${summary.words}</strong></div>
          <div><span>スコア</span><strong>${summary.score}</strong></div>
          <div><span>最大連撃</span><strong>${summary.maxCombo}</strong></div>
          ${summary.mode === "battle" ? `<div><span>のこりライフ</span><strong>${summary.lifeLeft}</strong></div>` : ""}
        </div>
        <div class="battle-unread"><h3>${esc(text.unread)}</h3>${unread ? `<ul>${unread}</ul><p>${esc(text.unreadNote)}</p>` : `<p>${esc(text.unreadNone)}</p>`}</div>
        ${summary.unfinished ? `<p>さいごの一語　<b>${esc(summary.unfinished.word)}</b> — ${esc(summary.unfinished.reading)}</p>` : ""}
        <p class="battle-credit"><small>${esc(text.credit)}</small></p>
      </div>`;
  }

  // ---- メニュー -------------------------------------------------------------------------------------
  function open(focusCard) {
    const save = SaveManager.ensure();
    const teacher = SaveManager.isTeacherMode(save);
    const text = data().text;
    const gradeLabel = grade => data().gradeLabel(grade);
    const history = KanjiBattleWords.historyOf(save.battle, today());
    const all = KanjiBattleWords.progressForGrades(history, data().keiko.grades);
    const cards = [{
      id: "keiko", name: text.keikoName, desc: `10〜1級 ／ ${data().keiko.questions}語 ／ 時間制限なし`, meta: "自力で10語読むと桜印。全部読めたら制覇！",
      progressHtml: `<span class="kb-overall">制覇した級 ${all.completeGrades.length} / ${data().keiko.grades.length}　${blossom(all.flowers)}</span>${readingLabel(all,false)}`,
      run() { openKeiko(); }
    }].concat((teacher || data().honors(save.battle).outfit ? data().opponents() : data().enemies).map((enemy) => {
      const {unlocked,label,index} = data().enemyGate(enemy,save);
      const best = save.battle.best[enemy.id];
      const progress = unlocked && KanjiBattleWords.progressForGrades(history,enemy.grades);
      return {
        id: enemy.id, name: "第"+(index+1)+"戦　"+(unlocked ? enemy.name : "？？？"), locked: !unlocked,
        portrait: enemy.artId,
        desc: enemy === data().special ? "全級" : unlocked ? enemy.grades.map(gradeLabel).join("〜") : "",
        meta: unlocked ? `HP ${enemy.hp}${best ? ` ／ ベスト ${best}` : ""}` : label+"で かいほう",
        progressHtml: unlocked ? winLabel(save.battle,enemy.id) + readingLabel(progress,false) : "",
        run() { begin("battle", { enemyId: enemy.id }); }
      };
    }));
    if (teacher || data().honors(save.battle).outfit) cards.push({id:"hachiyo",name:"八葉の衣装",desc:"まとめて着る",run() { NindaApp.closeMenuModal(false); LearningManager.open("wardrobe"); }});
    if (teacher || data().mastered(save.battle)) cards.push({id:"kanji-certificate",name:"漢字神",desc:"特別免状を見る",run() { NindaApp.closeMenuModal(false); NindaApp.showScreen("S5"); }});
    NindaApp.openMenuModal({ title: data().label, focusCard, readingGoal:data().readingTitle(save.battle).label, pace:SaveManager.battlePace(save), teacherBadge: teacher, cards, gallery:true,
      back: { label: "もどる", run() { NindaApp.closeMenuModal(true); } },
      footerHtml: `<p class="menu-footer-note">準1級・1級は辞書をもとに選んだ練習用の目安です。${esc(text.credit)}</p>` });
  }

  function openKeiko() {
    const text = data().text;
    const teacher = SaveManager.isTeacherMode();
    const grades = data().keiko.grades;
    const history = KanjiBattleWords.historyOf(SaveManager.ensure().battle, today());
    function practiceCard(levels, grade) {
      const progress = KanjiBattleWords.progressForGrades(history,levels);
      return {
        id: "keiko-" + (grade || "all"), name: grade ? data().gradeLabel(grade) : "ぜんぶ（10〜1級）",
        desc: grade && grade < 2 ? "辞書から選んだ練習用（級は目安）" : "時間制限なし・ヒントあり",
        meta: `出題ずみ ${progress.seen}/${progress.total}語 ／ ふくしゅう ${progress.due}語 ／ ${data().keiko.questions}語でおわり`,
        progressHtml: readingLabel(progress,!!grade),
        run() { begin("keiko", {grades: levels}); }
      };
    }
    const cards = grades.map(grade => practiceCard([grade],grade));
    cards.push(practiceCard(grades));
    if (teacher || data().mastered(SaveManager.ensure().battle)) {
      cards.unshift({id:"kanji-certificate",name:"漢字神",desc:"特別免状を見る",
        run() { NindaApp.closeMenuModal(false); NindaApp.showScreen("S5"); }});
    }
    NindaApp.openMenuModal({ title: `${data().label} ／ ${text.keikoName}`, teacherBadge: teacher, cards, back: { label: "もどる", run: open } });
  }

  return { open, openKeiko, begin, battleUnlocked, isRunning: () => !!run, currentView };
})();
