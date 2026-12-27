// 漢字の陣を、本物の TrainingManager・InputEngine・SaveManager とつないで通しで確かめる(ブラウザなし)。
// 画面(DOM)は何でも受けとる代役、時計はこの中で進める。KanjiBattleView は記録するだけの代役。
//   node scripts/check-kanji-battle-flow.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scripts = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
let realView;
const plain = (value) => JSON.parse(JSON.stringify(value));
let tests = 0;
function test(name, fn) { fn(); tests += 1; console.log(`OK ${name}`); }

function world(options = {}) {
  let now = 1_000_000;
  let nextTimer = 1;
  const timers = [];
  const values = new Map();
  const handlers = {};
  const elements = new Map();
  const fakeElement = (id) => ({
    id, hidden: false, innerHTML: "", textContent: "", dataset: {}, style: { setProperty() {} }, offsetWidth: 0, offsetParent: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, addEventListener() {},
    querySelector: () => null, querySelectorAll: () => [], replaceChildren() {}, appendChild() {}, remove() {}, focus() {}, closest: () => null
  });
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [Date.UTC(2026, 11, 18, 3) + (now - 1_000_000)])); } static now() { return Date.UTC(2026, 11, 18, 3) + (now - 1_000_000); } }
  const document = {
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    getElementById(id) {
      if (!elements.has(id)) { const element = fakeElement(id); if (["menuOverlay", "resultOverlay", "imeOverlay"].includes(id)) element.hidden = true; elements.set(id, element); }
      return elements.get(id);
    },
    querySelectorAll: () => [], body: { appendChild() {} }, activeElement: null,
    // 結果画面の <h2> を取りだす parseResultBody のための、ごく小さな template の代役
    createElement(tag) {
      if (tag !== "template") return fakeElement("x");
      const template = { html: "", get innerHTML() { return this.html; }, set innerHTML(value) { this.html = String(value); } };
      template.content = { querySelector: (selector) => {
        const match = selector === "h2" ? /<h2[^>]*>([\s\S]*?)<\/h2>/.exec(template.html) : null;
        return match ? { textContent: match[1].replace(/<[^>]+>/g, ""), remove() { template.html = template.html.replace(match[0], ""); } } : null;
      } };
      return template;
    }
  };
  const setTimer = (fn, delay, every) => { const id = nextTimer++; timers.push({ id, at: now + Math.max(0, delay || 0), fn, every }); return id; };
  const clear = (id) => { const index = timers.findIndex((timer) => timer.id === id); if (index >= 0) timers.splice(index, 1); };
  const noop = () => {};
  const context = vm.createContext({ console, TextEncoder, Date: FakeDate, document, performance: { now: () => now },
    localStorage: { getItem: (key) => values.get(key) || null, setItem: (key, value) => { values.set(key, value); }, removeItem: (key) => values.delete(key) },
    setTimeout: (fn, delay) => setTimer(fn, delay), clearTimeout: clear, setInterval: (fn, delay) => setTimer(fn, delay, delay), clearInterval: clear,
    addEventListener: noop, alert: noop });
  context.window = context; context.globalThis = context;
  const warnings = [];
  context.console = { log: console.log, error: console.error, warn: (...args) => warnings.push(args.map(String).join(" ")) };
  for (const file of scripts) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  const shown = { menus: [] };
  // main.js の NindaApp は const で宣言されているので、同じオブジェクトの関数を差しかえる
  Object.assign(context.NindaApp, { showScreen() {}, closeMenuModal() {}, renderHome() {}, openMenuModal(menu) { shown.menus.push(menu); }, openJissenMenu() {} });
  const view = { log: [], events: [], renders: [], clocks: [], mounted: 0, unmounted: 0, opts: null, last: null,
    mount(rootElement, opts) { this.mounted += 1; this.opts = opts; }, render(props) { this.last = plain(props); this.renders.push(this.last); this.log.push({ call: "render", questionId: this.last.prompt.questionId }); },
    renderClock(clock) { this.clocks.push(plain(clock)); }, play(event) { this.events.push(plain(event)); this.log.push({ call: "play", questionId: event.questionId, type: event.type }); }, unmount() { this.unmounted += 1; } };
  realView = context.KanjiBattleView;                       // index.html が読みこんだ本物(js/kanji-battle-view.js)
  delete context.KanjiBattleView;                           // このファイルの試験では、記録するだけの代役か「なし」にさしかえる
  if (options.view === "real") context.KanjiBattleView = realView;
  else if (options.view !== false) context.KanjiBattleView = view;
  const advance = (ms) => {
    const target = now + ms;
    for (;;) {
      const due = timers.filter((timer) => timer.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      now = Math.max(now, due.at);
      if (due.every) due.at += due.every; else timers.splice(timers.indexOf(due), 1);
      due.fn();
    }
    now = target;
  };
  const press = (key) => {
    const event = { key, keyCode: key.toUpperCase().charCodeAt(0), ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false, defaultPrevented: false,
      target: { closest: () => null }, preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() {} };
    for (const handler of handlers.keydown || []) handler(event);
  };
  context.SaveManager.create("テスト", "kyu10");
  if (options.dan !== false) context.SaveManager.update((save) => { save.dan = options.dan || "genin"; });
  return { context, view, advance, press, shown, warnings, elements, save: () => context.SaveManager.ensure(),
    now: () => now, result: () => elements.get("resultModalMount") ? elements.get("resultModalMount").innerHTML : "" };
}

// いまの問題の読み・ローマ字(ビューに渡された props から)
const questionOf = (w) => w.context.KanjiBattleWords.byId(w.view.last.prompt.questionId);
const romajiOf = (w) => w.context.InputEngine.preferredRomaji(questionOf(w).reading);
function typeWord(w, until) {
  const keys = romajiOf(w).split("");
  keys.slice(0, until === undefined ? keys.length : until).forEach((key) => w.press(key));
  return keys.length;
}
const nextWord = (w) => w.advance(150);
const events = (w, type) => w.view.events.filter((event) => event.type === type);
const props = (w) => w.view.last;

test("いりぐち: 実戦の間・修行メニューにあり、けいこは最初から、実戦は下忍から", () => {
  const w = world({ dan: false });
  assert.ok(w.context.RANK_DATA.jissenMenu.some((menu) => menu.kind === "battle" && menu.unlockDan === "genin"));
  w.context.KanjiBattleManager.open();
  const menu = w.shown.menus.at(-1);
  assert.deepEqual(plain(menu.cards.map((card) => card.id)), ["keiko", "sumi-kozo", "kami-fubuki", "karakuri-fude", "oo-suzuri", "kuro-byobu", "yoto-kagura", "shikkoku-tengu", "kanji-daimaou"]);
  assert.equal(menu.cards[0].locked, undefined); assert.ok(menu.cards.slice(1).every((card) => card.locked === true));
  assert.equal(w.context.KanjiBattleManager.battleUnlocked(w.save()), false);
  w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });          // 下忍前は始まらない
  assert.equal(w.context.TrainingManager.isActive(), false);
  const genin = world({ dan: "genin" }); genin.context.KanjiBattleManager.open();
  assert.ok(genin.shown.menus.at(-1).cards.slice(0,2).every((card) => card.locked !== true));
  genin.context.KanjiBattleManager.openKeiko();
  assert.equal(genin.shown.menus.at(-1).cards.length, 13);                          // 10〜1級と「ぜんぶ」
});

test("実戦バトル: 打鍵ではHPが減らず、1語うちきるとまとめてダメージ。stageId は battle", () => {
  const w = world();
  w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  assert.equal(w.view.mounted, 1); assert.equal(w.context.TrainingManager.isActive(), true);
  assert.equal(props(w).battleState, "typing"); assert.equal(props(w).mode, "battle"); assert.equal(props(w).enemy.enemyHp, 60);
  assert.equal(props(w).prompt.reading, "", "最初は読みを伏せている"); assert.equal(props(w).hint.canHint, true); assert.equal(props(w).hud.remainingSeconds, 180);
  const total = romajiOf(w).length;
  typeWord(w, total - 1);
  assert.equal(props(w).enemy.enemyHp, 60, "最後の1打の前まではHPは減らない");
  assert.equal(events(w, "keyHit").length, total - 1); assert.equal(events(w, "wordHit").length, 0);
  assert.equal(events(w, "waveStart").length, 1);
  w.press(romajiOf(w)[total - 1]);
  assert.equal(events(w, "wordHit").length, 1); assert.ok(props(w).enemy.enemyHp < 60);
  assert.equal(props(w).enemy.enemyHp, 60 - events(w, "wordHit")[0].damage);
  assert.equal(props(w).hud.score, events(w, "wordHit")[0].damage); assert.equal(props(w).hud.combo, 1);
  assert.deepEqual(plain(Object.keys(events(w, "wordHit")[0]).sort()), ["damage", "defeated", "enemyId", "questionId", "runId", "seq", "type"]);
  const seqs = w.view.events.map((event) => event.seq); assert.deepEqual(seqs, seqs.slice().sort((a, b) => a - b)); assert.equal(new Set(seqs).size, seqs.length);
  nextWord(w); assert.equal(props(w).battleState, "typing"); assert.equal(props(w).enemy.enemyHp, 60 - events(w, "wordHit")[0].damage);
  const config = w.save().eventLog; assert.equal(config.length, 0, "戦いの途中では記録は増えない");
});

test("ヒント: ボタンで読みとローマ字が開き、開いた語はダメージが半減する", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  const word = questionOf(w);
  w.view.opts.onHintChange(true);
  assert.equal(props(w).prompt.reading, word.reading); assert.equal(props(w).hint.hintOpen, true);
  assert.equal(props(w).prompt.remainingRomaji, romajiOf(w)); assert.ok(props(w).guide.expectedKeys.length > 0); assert.equal(props(w).guide.guideLevel, 1);
  w.view.opts.onHintChange(false); assert.equal(props(w).prompt.reading, ""); assert.equal(props(w).prompt.remainingRomaji, "");
  typeWord(w);
  const damage = events(w, "wordHit")[0].damage;
  assert.equal(damage, w.context.KanjiBattleEngine.damageFor({ units: word.units, gaugeRemaining: 1, combo: 0, hintUsed: true }), "ゲージがほぼ満タンのとき、半減の値になる");
  assert.ok(damage < w.context.KanjiBattleEngine.damageFor({ units: word.units, gaugeRemaining: 1, combo: 0, hintUsed: false }));
  assert.equal(events(w, "comboStep").length, 0, "ヒントを使った語は連撃が増えない");
});

test("ミス: 被弾せず、同じ単位2回で指ガイドが3秒だけ出る(読みは伏せたまま)", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  w.press("1".replace("1", "q")); w.press("q");
  assert.equal(events(w, "miss").length, 2); assert.equal(props(w).hud.playerHp, 5);
  assert.equal(props(w).guide.rescue, true); assert.equal(props(w).prompt.reading, ""); assert.ok(props(w).guide.expectedKeys.length > 0);
  w.advance(3300); assert.equal(props(w).guide.rescue, false);
  assert.equal(w.context.TrainingManager.isActive(), true);
});

test("時間切れの被弾: ライフが減り、読みが自動で開き、その問題ではもう攻撃してこない", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  const interval = props(w).clock.attackIntervalMs;
  assert.equal(interval, 7000 + 900 * romajiOf(w).length); assert.equal(props(w).clock.hidden, false);
  w.advance(interval - 300); assert.equal(events(w, "playerHit").length, 0); assert.equal(props(w).clock.attackWarning, true);
  assert.ok(w.view.clocks.length > 0, "ゲージは renderClock で更新される");
  w.advance(600);
  assert.equal(events(w, "playerHit").length, 1); assert.equal(props(w).hud.playerHp, 4);
  assert.equal(props(w).prompt.reading, questionOf(w).reading); assert.equal(props(w).hint.canHint, false);
  w.advance(60000); assert.equal(events(w, "playerHit").length, 1); assert.equal(props(w).hud.playerHp, 4);
  assert.equal(props(w).clock.hidden, false, "被弾のあとも、自分のHPと時計はかくさない");
  // 実戦の残り時間は、打鍵がなくても時計の更新(renderClock)で毎回とどく
  const last = w.view.clocks.at(-1); assert.ok(Number.isFinite(last.remainingSeconds) && last.remainingSeconds < 180 && last.remainingSeconds > 100, String(last.remainingSeconds));
  assert.equal(w.save().totals.miss, 0, "読めなかったミスは通常のミス合計に混ざらない");
});

test("敵をたおす: 演出のあとで結果が出て、最高スコア・図鑑・苦手語が記録される。昇段・級・打鍵の統計は動かない", () => {
  const w = world(); const before = plain(w.save());
  w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  const seen = []; let guard = 0;
  w.view.opts.onHintChange(true);                                                       // 最初の1語はヒントを使う → 苦手語に入る
  while (!events(w, "wordHit").some((event) => event.defeated) && guard++ < 30) {
    seen.push(questionOf(w).id); typeWord(w); nextWord(w);
  }
  assert.ok(events(w, "wordHit").some((event) => event.defeated), "HP60は数語でたおせる");
  assert.equal(props(w).battleState, "waveClear"); assert.equal(w.context.TrainingManager.isActive(), true, "演出のあいだはまだ終わらない");
  w.advance(2000);
  assert.equal(w.context.TrainingManager.isActive(), false);
  const html = w.result(); assert.match(html, /てきをたおした！/); assert.match(html, /まだ読めなかった漢字/);
  assert.doesNotMatch(html, /ためしにいどむ|正確率/);
  const save = w.save();
  assert.match(html, /もういちど.*敵を選ぶ.*さとへもどる/s);
  assert.deepEqual(plain(save.battle.book), ["sumi-kozo"]); assert.ok(save.battle.best["sumi-kozo"] > 60);
  assert.deepEqual(plain(save.battle.seen), seen, "撃破後の予備は記録しない");
  assert.deepEqual(Object.keys(save.battle.weak), [seen[0]]);                           // ヒントを使った語だけ
  assert.equal(save.dan, "genin"); assert.deepEqual(plain(save.practicedStages), plain(before.practicedStages)); assert.deepEqual(plain(save.practicedDans), plain(before.practicedDans));
  assert.equal(save.totals.keys, before.totals.keys); assert.equal(save.totals.correct, before.totals.correct); assert.equal(save.totals.miss, before.totals.miss); assert.equal(save.totals.words, seen.length); assert.deepEqual(plain(save.keyStats), {}); assert.deepEqual(plain(save.unitStats), {});
  const entry = save.eventLog.at(-1); assert.equal(entry.type, "session_end"); assert.equal(entry.stageId, "battle"); assert.equal(entry.completed, true); assert.deepEqual(plain(entry.readings), []);
  assert.equal(w.view.unmounted, 0, "結果の画面のうしろに、戦いの画面がのこっている"); 
  w.context.TrainingManager.stop(true); assert.equal(w.view.unmounted, 1);
  w.context.KanjiBattleManager.open();
  assert.equal(w.shown.menus.at(-1).cards[2].locked, false);
});

test("やられた: ライフ0で負け。大すずりは1回でライフ2へる", () => {
  const w = world(); w.context.SaveManager.update(s=>{s.battle.book=["sumi-kozo","kami-fubuki","karakuri-fude"];}); w.context.KanjiBattleManager.begin("battle", { enemyId: "oo-suzuri" });
  let guard = 0;
  while (props(w).battleState !== "lost" && guard++ < 6) {
    w.advance(props(w).clock.attackIntervalMs + 100);          // 1問につき攻撃は1回。読みを見ながら打ちきって、つぎの問題へ
    if (props(w).battleState === "lost") break;
    typeWord(w); nextWord(w);
  }
  assert.equal(props(w).hud.playerHp, 0, "5 → 3 → 1 → 0"); assert.equal(props(w).battleState, "lost");
  assert.equal(events(w, "playerHit").length, 3);
  w.advance(2000);
  assert.equal(w.context.TrainingManager.isActive(), false); assert.match(w.result(), /やられた…/);
  assert.equal(w.save().battle.wins, undefined);
  assert.ok(w.save().battle.best["oo-suzuri"] > 0, "やられても、与えたダメージ分のスコアは残る"); assert.deepEqual(plain(w.save().battle.book), ["sumi-kozo","kami-fubuki","karakuri-fude"], "たおしていないので図鑑には入らない");
});

test("制限時間180秒で終わる(時間切れ)", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  w.view.opts.onHintChange(true);
  const last = questionOf(w).id;
  w.advance(179000); assert.equal(w.context.TrainingManager.isActive(), true);
  w.advance(1500); assert.equal(w.context.TrainingManager.isActive(), false);
  assert.match(w.result(), /時間切れ/);
  assert.deepEqual(plain(w.save().battle.pending), [last]);
  assert.deepEqual(plain(w.save().battle.weak), {});
  w.context.KanjiBattleManager.begin("keiko", {grades:[10,9]});
  typeWord(w); nextWord(w);
  assert.equal(questionOf(w).id, last);
  typeWord(w); w.context.TrainingManager.stop(true);
  assert.ok(!w.save().battle.pending?.length);
});

test("けいこ: 攻撃もライフ減も時間切れもなく、20語で終わる。読めなかった語は記録される", () => {
  const w = world({ dan: false });
  w.context.KanjiBattleManager.begin("keiko", { grades: [10] });
  assert.equal(props(w).mode, "keiko"); assert.equal(props(w).enemy.enemyMaxHp, 20); assert.equal(props(w).clock.hidden, true); assert.equal(props(w).hud.remainingSeconds, null);
  w.advance(10 * 60 * 1000);
  assert.equal(w.context.TrainingManager.isActive(), true); assert.equal(props(w).hud.playerHp, 5); assert.equal(events(w, "playerHit").length, 0);
  const first = questionOf(w).id; w.view.opts.onHintChange(true);
  for (let i = 0; i < 20; i += 1) { assert.equal(questionOf(w).grade, 10); typeWord(w); if (i < 19) nextWord(w); }
  assert.equal(props(w).battleState, "waveClear"); assert.equal(props(w).enemy.enemyHp, 0);
  w.advance(2000);
  assert.equal(w.context.TrainingManager.isActive(), false); assert.match(w.result(), /けいこ、おつかれさま！/);
  assert.deepEqual(Object.keys(w.save().battle.weak), [first]); assert.deepEqual(plain(w.save().battle.best), {});
});

test("先生モード: 何も記録しない", () => {
  const w = world(); w.context.SaveManager.update((save) => { save.settings.teacherMode = true; });
  w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  w.view.opts.onHintChange(true); typeWord(w);
  w.advance(180000 + 1500);
  assert.equal(w.context.TrainingManager.isActive(), false);
  assert.deepEqual(plain(w.save().battle), { v: 1, weak: {}, best: {}, book: [] });
  assert.equal(w.save().eventLog.length, 0);
});

test("途中でやめる: 画面をかたづけ、読めなかった語だけ記録する。もういちどで前の画面を引きずらない", () => {
  const w = world(); w.context.SaveManager.update(s=>{s.battle.book=["sumi-kozo"];}); w.context.KanjiBattleManager.begin("battle", { enemyId: "kami-fubuki" });
  const hinted = questionOf(w).id; w.view.opts.onHintChange(true); typeWord(w); nextWord(w);
  w.context.TrainingManager.stop(true);
  assert.equal(w.view.unmounted, 1); assert.equal(w.context.KanjiBattleManager.isRunning(), false);
  assert.deepEqual(Object.keys(w.save().battle.weak), [hinted]); assert.deepEqual(plain(w.save().battle.best), {}, "やめたときは最高スコアを更新しない");
  w.context.KanjiBattleManager.begin("battle", { enemyId: "kami-fubuki" });
  w.context.KanjiBattleManager.begin("battle", { enemyId: "kami-fubuki" });
  assert.equal(w.view.mounted, 3); assert.equal(w.view.unmounted, 2);
});

test("KanjiBattleView がなくても落ちない(簡易ビューで進み、結果まで出る)", () => {
  const w = world({ view: false });
  assert.equal(w.context.KanjiBattleView, undefined);
  w.context.KanjiBattleManager.begin("keiko", { grades: [9] });
  assert.equal(w.context.TrainingManager.isActive(), true);
  w.press("q"); w.press("q"); w.advance(5000);
  const pool = w.context.KanjiBattleWords.poolForGrades([9]);
  assert.ok(pool.length > 0);
  w.context.TrainingManager.stop(true);
  assert.equal(w.context.KanjiBattleManager.isRunning(), false);
});

test("ビューの関数がこわれていても、戦いは止まらない", () => {
  const w = world(); w.view.render = () => { throw new Error("boom"); }; w.view.play = () => { throw new Error("boom"); };
  w.context.KanjiBattleManager.begin("keiko", { grades: [10] });
  assert.doesNotThrow(() => { w.view.last = { prompt: { questionId: "" } }; w.press("q"); w.advance(500); });
  assert.ok(w.warnings.some((line) => /KanjiBattleView\.(render|play) failed/.test(line)));
});

test("render → play の順: 演出を送るときは、その問題の最新の状態が先にビューへ渡っている", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  w.view.opts.onHintChange(true);
  typeWord(w); nextWord(w); typeWord(w, 2); w.press("q"); w.press("q"); w.advance(props(w).clock.attackIntervalMs + 200);
  let rendered = "";
  w.view.log.forEach((entry, i) => {
    if (entry.call === "render") rendered = entry.questionId;
    else assert.equal(entry.questionId, rendered, `play(${entry.type}) #${i} の前に、同じ問題の render が必要`);
  });
  const types = new Set(w.view.log.filter((entry) => entry.call === "play").map((entry) => entry.type));
  for (const type of ["waveStart", "keyHit", "wordHit", "miss", "playerHit"]) assert.ok(types.has(type), type);
  // 読みが伏せられているあいだも、かな単位の数は渡る(進みぐあいの表示用)
  const hidden = w.view.renders.find((p) => p.hint.hintOpen === false && p.prompt.unitIndex === 0);
  assert.equal(hidden.prompt.kanaUnits.length, hidden.prompt.unitCount); assert.ok(hidden.prompt.kanaUnits.every((kana) => kana === ""));
});

test("本物の KanjiBattleView: 5つの関数・絵のID・読みこみ順・登録", () => {
  const w = world();
  assert.deepEqual(plain(Object.keys(realView).sort()), ["mount", "play", "render", "renderClock", "unmount"]);
  const viewSource = fs.readFileSync(path.join(root, "js/kanji-battle-view.js"), "utf8");
  const data = w.context.KANJI_BATTLE_DATA;
  const artIds = [...data.enemies.map((enemy) => enemy.artId), data.keikoTarget.artId];
  assert.equal(artIds.length, 9);
  for (const artId of artIds) assert.ok(viewSource.includes(`["${artId}", illustration(`), `View に絵 ${artId} がない`);
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const at = (needle) => { const i = html.indexOf(needle); assert.ok(i >= 0, needle); return i; };
  assert.ok(at('href="dojo-design.css"') < at('href="kanji-battle.css"'));
  assert.ok(at("js/guide-renderer.js") < at("js/kanji-battle-view.js") && at("js/kanji-battle-view.js") < at("js/kanji-battle-manager.js"));
  assert.match(html, /<main class="dojo">[\s\S]*?<div id="battleMount" class="battle-mount" hidden><\/div>/);
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.ok(sw.includes('"kanji-battle-view"') && sw.includes('"kanji-battle.css"'));
});

test("本物の KanjiBattleView が読みこまれていても(DOMがこわれた環境でも)戦いは止まらない。二重に画面を出さない", () => {
  const w = world({ view: "real" });
  assert.doesNotThrow(() => { w.context.KanjiBattleManager.begin("keiko", { grades: [10] }); w.press("q"); w.advance(500); });
  assert.equal(w.context.TrainingManager.isActive(), true);
  assert.equal(w.context.KanjiBattleManager.currentView(), w.context.KanjiBattleView, "本物があれば簡易ビューは使わない");
  w.context.TrainingManager.stop(true);
});

test("のこり時間(remainingSeconds): 実戦は毎回の時計更新でへり、一時停止中は進まず、けいこは null。攻撃ゲージとは別", () => {
  const w = world(); w.context.KanjiBattleManager.begin("battle", { enemyId: "sumi-kozo" });
  w.view.opts.onHintChange(true);
  const remaining = () => w.view.clocks.at(-1).remainingSeconds;
  w.advance(200); assert.equal(remaining(), 180);
  w.advance(3000); const a = remaining(); w.advance(5000); const b = remaining();
  assert.ok(a === 177 || a === 176, String(a)); assert.equal(a - b, 5, `${a} → ${b}`);
  assert.ok(w.view.clocks.at(-1).attackRemainingMs < props(w).clock.attackIntervalMs, "攻撃ゲージは別の値で動く");
  w.context.TrainingManager.setPaused(true); w.advance(500); const c = remaining(); w.advance(8000); assert.equal(remaining(), c, "一時停止中は進まない");
  assert.equal(events(w, "playerHit").length, 0, "一時停止中は攻撃も来ない");
  w.context.TrainingManager.setPaused(false); w.advance(2500); assert.ok(remaining() < c);
  const k = world(); k.context.KanjiBattleManager.begin("keiko", { grades: [10] }); k.advance(3000);
  assert.equal(k.view.clocks.at(-1).remainingSeconds, null); assert.equal(k.view.clocks.at(-1).hidden, true);
});

test("上忍でも順番に撃破して解放。先生は全員確認できる", () => {
  const w = world({dan:"jonin"}), {KANJI_BATTLE_DATA:d,KanjiBattleManager:m,SaveManager:s} = w.context;
  for (const [i,e] of d.enemies.entries()) {
    if (!i) continue;
    m.begin("battle",{enemyId:e.id});
    assert.equal(m.isRunning(),false);
    s.update(save=>{save.battle.book.push(d.enemies[i-1].id);});
    m.begin("battle",{enemyId:e.id});
    assert.ok(m.isRunning());
    assert.ok(e.grades.includes(questionOf(w).grade));
    w.context.TrainingManager.stop(true);
  }
  s.update(save=>{save.battle.book=["oo-suzuri"];});
  assert.ok(!d.enemyGate(d.enemies[4],w.save()).unlocked);
  s.setSetting("teacherMode",true);
  assert.ok(d.enemies.every(e=>d.enemyGate(e,w.save()).unlocked));
});

test("出題済みは予備を含まず、復元後もヒントの語だけが次の20問に戻る", () => {
  const w = world({dan:false});
  const {SaveManager:s, KanjiBattleManager:m} = w.context;
  const practice = (hint) => {
    m.begin("keiko", {grades:[10]});
    const ids = [];
    for (let i=0; i<20; i++) {
      ids.push(questionOf(w).id);
      if (!i && hint) w.view.opts.onHintChange(true);
      typeWord(w);
      if (i<19) nextWord(w);
    }
    w.advance(2000);
    return ids;
  };
  const first = practice(true);
  assert.deepEqual(plain(s.load().battle.seen), first);
  const backup = s.exportBackup();
  s.update(save => {delete save.battle.seen;});
  s.restoreBackup(backup);
  m.openKeiko();
  assert.match(w.shown.menus.at(-1).cards[0].meta, /出題ずみ 20.*ふくしゅう 1語/);
  const second = practice(false);
  assert.deepEqual(second.filter(id => first.includes(id)), [first[0]]);
  assert.equal(s.load().battle.seen.length,39);
  const third = practice(false);
  assert.ok(third.every(id => !first.includes(id) && !second.includes(id)));
});

test("各級とぜんぶのけいこは重複なく20問を打ち切って終了", () => {
  const w = world({dan:false});
  const {KanjiBattleManager:m, KanjiBattleWords:words} = w.context;
  for (const grades of [...words.GRADES.map(g => [g]), words.GRADES]) {
    m.begin("keiko", {grades});
    const seen = new Set();
    for (let i = 0; i < 20; i++) {
      const q = questionOf(w);
      assert.ok(grades.includes(q.grade));
      seen.add(q.id);
      assert.equal(props(w).enemy.enemyHp, 20 - i);
      typeWord(w);
      if (i < 19) nextWord(w);
    }
    assert.equal(seen.size, 20);
    assert.equal(props(w).battleState, "waveClear");
    w.advance(2000);
    assert.equal(w.context.TrainingManager.isActive(), false);
  }
});

test("けいこ12級と旧ID・準級の苦手記録を保持", () => {
  const w=world({dan:false});
  const {SaveManager:s,KanjiBattleManager:m,KanjiBattleWords:words}=w.context;
  const weak={};
  for(const grade of words.GRADES){
    m.begin("keiko",{grades:[grade]});
    const q=questionOf(w);
    assert.equal(q.grade,grade);
    weak[q.id]=[1,"2026-12-21",1];
    w.context.TrainingManager.stop(true);
  }
  const battle={v:1,weak,best:{"kami-fubuki":321,"kanji-daimaou":543},book:["kami-fubuki","kuro-byobu"]};
  s.update(save=>{save.battle=battle;});
  assert.deepEqual(plain(s.load().battle),battle);
});

test("撃破回数はボスごとに1勝1回。繰り返し・旧版・中断・復元を区別", () => {
  const w=world(), {SaveManager:s, KanjiBattleManager:m, TrainingManager:t}=w.context;
  const win = id => {
    m.begin("battle",{enemyId:id});
    for(let i=0; props(w).battleState!=="waveClear" && i<40; i++) {
      typeWord(w); nextWord(w);
    }
    assert.equal(props(w).battleState,"waveClear");
    w.advance(2000);
    t.stop(true);
  };
  win("sumi-kozo");
  win("sumi-kozo");
  win("kami-fubuki");
  m.begin("battle",{enemyId:"sumi-kozo"});
  typeWord(w);
  t.stop(true);
  const saved = s.parseBackup(s.exportBackup()).battle;
  assert.deepEqual(plain(saved.wins), {"sumi-kozo":{count:2,atLeast:false},"kami-fubuki":{count:1,atLeast:false}});
  assert.deepEqual(plain(saved.book),["sumi-kozo","kami-fubuki"]);
  s.update(save=>{delete save.battle.wins;});
  m.open();
  assert.match(w.shown.menus.at(-1).cards[1].progressHtml,/撃破 1回以上/);
  win("sumi-kozo");
  assert.deepEqual(plain(s.load().battle.wins["sumi-kozo"]),{count:2,atLeast:true});
  s.update(save=>{save.battle.wins={"sumi-kozo":{count:-2},"unknown":{count:2}};});
  assert.equal(s.load().battle.wins, undefined);
});

test("けいこだけで級を制覇できる。ヒントは数えず、次の自力読みで達成し、後の復習でも減らない", () => {
  const w = world({dan:false});
  const {SaveManager:s, KanjiBattleManager:m, KanjiBattleWords:words} = w.context;
  const pool = words.poolForGrades([10]);
  const last = pool.at(-1).id;
  s.update(save=>{save.battle.readIds=pool.slice(0,-1).map(v=>v.id);});
  function play(hint) {
    m.begin("keiko",{grades:[10]});
    for (let i=0; i<20; i++) {
      if (hint && questionOf(w).id===last) w.view.opts.onHintChange(true);
      typeWord(w);
      if (i<19) nextWord(w);
    }
    w.advance(2000);
  }
  play(true);
  assert.equal(s.load().battle.readIds.length,pool.length-1);
  assert.match(w.result(),/あと1語で制覇/);
  play(false);
  assert.match(w.result(),/10級 制覇！/);
  assert.equal(s.load().battle.readIds.length,pool.length);
  assert.equal(s.load().battle.wins,undefined);
  s.update(save=>{save.battle.weak[last]=[0,"2026-01-01",1];});
  play(true);
  assert.equal(s.parseBackup(s.exportBackup()).battle.readIds.length,pool.length);
  assert.doesNotMatch(w.result(),/10級 制覇！/);
  assert.match(w.result(),/kb-conquer/);
});

test("中間称号は境界をこえた回のみに表示し、次の目標を更新する", () => {
  const w=world({dan:false});
  const {SaveManager:s,KanjiBattleManager:m,KanjiBattleWords:words}=w.context;
  s.update(save=>{save.battle.readIds=words.poolForGrades([9]).slice(0,9).map(q=>q.id);});
  m.open();
  assert.match(w.shown.menus.at(-1).readingGoal,/あと1語で「読みはじめ」/);
  for(const count of [1,0]){
    m.begin("keiko",{grades:[10]});
    for(let i=0;i<20;i++){
      typeWord(w);
      if(i<19) nextWord(w);
    }
    w.advance(2000);
    assert.equal((w.result().match(/称号「読みはじめ」/g)||[]).length,count);
    m.open();
    assert.match(w.shown.menus.at(-1).readingGoal,/読みはじめ.*読み見習い/);
  }
});

test("八葉・虹印・漢字神は対象の全IDだけで解放", () => {
  const w=world(), {KANJI_BATTLE_DATA:d,SaveManager:s,KanjiBattleManager:m}=w.context;
  s.update(x=>{x.battle.book=d.enemies.map(e=>e.id); x.battle.wins=Object.fromEntries(d.enemies.map((e,i)=>[e.id,{count:i?10:9}]));});
  assert.equal(w.save().game.owned.filter(id=>id.endsWith("-hachiyo")).length,3);
  m.begin("battle",{enemyId:d.special.id}); assert.ok(!m.isRunning());
  const ids=w.context.KanjiBattleWords.poolForGrades(d.keiko.grades).map(q=>q.id);
  assert.ok(!d.mastered({readIds:[...ids.slice(1),ids[1],"unknown"]}));
  s.update(x=>{x.battle.readIds=ids;x.battle.wins[d.enemies[0].id].count++;});
  assert.ok(w.save().nicknames.includes("kanji-god"));
  m.begin("battle",{enemyId:d.special.id}); assert.ok(m.isRunning());
});

test("実戦・けいこで救済した語は未完でも復習。桜印・制覇に加算しない", () => {
  for (const mode of ["keiko","battle"]) for (const finish of [true,false]) {
    const w=world(), c=w.context, W=c.KanjiBattleWords;
    c.KanjiBattleManager.begin(mode,{enemyId:"sumi-kozo",grades:[10]});
    const {id,grade}=questionOf(w);
    const ids=W.poolForGrades([grade]).map(q=>q.id).filter(k=>k!==id);
    c.SaveManager.update(x=>{x.battle.readIds=ids.slice(0,9);});
    w.press("q"); w.press("q");
    assert.ok(props(w).guide.rescue);
    if(finish){typeWord(w);nextWord(w);}
    c.TrainingManager.stop(true);
    const b=w.save().battle, progress=W.progressForGrades(W.historyOf(b),[grade]);
    assert.equal(progress.flowers,0);
    assert.equal(progress.read,9);
    assert.ok(!progress.complete && !b.readIds.includes(id));
    assert.ok(finish ? b.weak[id] : b.pending.includes(id));
    const history=W.historyOf(b,new Date(2030,0,1));
    assert.ok(history.due.has(id));
    assert.ok(W.pickQuestions(W.poolForGrades([grade]),b.weak,20,{history,rng:W.mulberry32(88)}).some(q=>q.id===id));
  }
});

test("ゆったりは全9戦で300秒・間隔1.8倍・攻撃力1・勝利のみ加算", () => {
  const w=world(), c=w.context, d=c.KANJI_BATTLE_DATA, s=c.SaveManager;
  const original=JSON.stringify(d);
  s.update(x=>{
    x.battle.best[d.special.id]=1;
    x.battle.book=d.enemies.map(e=>e.id);
    x.battle.wins=Object.fromEntries(d.enemies.map(e=>[e.id,{count:10}]));
  });
  s.setSetting("battlePace","slow");
  for(const enemy of d.opponents()){
    c.KanjiBattleManager.begin("battle",{enemyId:enemy.id});
    assert.equal(props(w).hud.remainingSeconds,300);
    const interval=c.KanjiBattleEngine.attackIntervalMs(enemy,questionOf(w).keys);
    assert.equal(props(w).clock.attackIntervalMs,Math.round(interval*1.8));
    w.advance(Math.round(interval*1.8)+150);
    assert.equal(props(w).hud.playerHp,4);
    for(let i=0;i<50 && props(w).battleState!=="waveClear";i++){ typeWord(w); nextWord(w); }
    w.advance(2000);
    assert.match(w.result(),/ゆったり/);
    assert.doesNotMatch(w.result(),/新記録/);
    assert.equal(w.save().battle.wins[enemy.id].count,enemy===d.special?1:11);
    assert.deepEqual(plain(w.save().battle.best),{[d.special.id]:1});
  }
  assert.equal(JSON.stringify(d),original);
  c.KanjiBattleManager.begin("keiko");
  assert.equal(props(w).hud.remainingSeconds,null);
});
console.log(`OK kanji battle flow: ${tests} tests`);
