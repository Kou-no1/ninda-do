// 漢字の読みバトルの計算・状態遷移(js/kanji-battle-engine.js)の単体テスト。
//   node scripts/check-kanji-battle-engine.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const context = vm.createContext({ console });
context.globalThis = context;
for (const file of ["data/romaji-data.js", "js/input-engine.js", "data/kanji-battle-data.js", "data/words/kanji-yomi.js", "js/kanji-battle-words.js", "js/kanji-battle-engine.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const { KanjiBattleEngine: E, KanjiBattleWords: W, KANJI_BATTLE_DATA: DATA } = context;
const plain = (value) => JSON.parse(JSON.stringify(value));
let tests = 0;
function test(name, fn) { fn(); tests += 1; console.log(`OK ${name}`); }

const item = (word, reading, id = `g5-test-${reading}`) => W.toItem([id, word, reading]);
const NIGIRU = item("握る", "にぎる");           // 3かな
const BASE = { units: 3, gaugeRemaining: 0.5, combo: 2, hintUsed: false };
const correctKey = (battle, unitIndex, kana, key = "a", extra = {}) => E.onKey(battle, Object.assign({ correct: true, key, kana, unitIndex }, extra));
const missKey = (battle, unitIndex, kana) => E.onKey(battle, { correct: false, key: "z", kana, unitIndex });
function fight(enemyId = "sumi-kozo", mode = "battle") {
  const battle = E.createBattle({ mode, enemyId });
  return battle;
}
function ask(battle, it = NIGIRU) { return E.startQuestion(battle, it); }
function type(battle, it = NIGIRU) { it.kanaUnits.forEach((kana, index) => correctKey(battle, index, kana, "a", { wordDone: index === it.kanaUnits.length - 1 })); }

test("ダメージ式: かな数・速さ・連撃・ヒントで決まる(握る=24、ヒントで半減)", () => {
  assert.equal(E.damageFor(BASE), 24);                                  // 3 + (8+6)×1.25×1.2 = 24
  assert.equal(E.damageFor(Object.assign({}, BASE, { hintUsed: true })), 12);
  assert.equal(E.damageFor({ units: 3, gaugeRemaining: 0, combo: 0 }), 17); // 3 + 14
  assert.equal(E.damageFor({ units: 3, gaugeRemaining: 1, combo: 0 }), 24); // 3 + 14×1.5
  assert.equal(E.damageFor({ units: 3, gaugeRemaining: 1, combo: 99 }), 35);       // 3 + 14×1.5×1.5 = 34.5 → 35
  assert.ok(E.damageFor({ units: 3, gaugeRemaining: 1, combo: 5 }) === E.damageFor({ units: 3, gaugeRemaining: 1, combo: 99 }), "連撃の上限は+50%");
  assert.ok(E.damageFor({ units: 6, gaugeRemaining: 0.5, combo: 0 }) > E.damageFor({ units: 2, gaugeRemaining: 0.5, combo: 0 }));
  assert.ok(E.damageFor({ units: 3, gaugeRemaining: 5, combo: 0 }) === E.damageFor({ units: 3, gaugeRemaining: 1, combo: 0 }), "ゲージの割合は0〜1");
  assert.ok(E.damageFor({ units: 0, gaugeRemaining: 0, combo: 0, hintUsed: true }) >= 1, "ダメージは最低1");
});

test("攻撃間隔: baseMs + perKeyMs × キー数(敵ごと)", () => {
  assert.equal(E.attackIntervalMs(DATA.enemies[0], 6), 7000 + 900 * 6);
  assert.equal(E.attackIntervalMs(DATA.enemies[3], 10), 5500 + 600 * 10);
  assert.equal(E.attackIntervalMs(null, 5), 0);
});

test("敵データ: 8体そろい、HP・攻撃・級・スコアが決まっている", () => {
  assert.deepEqual(plain(DATA.enemies.map((enemy) => enemy.id)), ["sumi-kozo", "kami-fubuki", "karakuri-fude", "oo-suzuri", "kuro-byobu", "yoto-kagura", "shikkoku-tengu", "kanji-daimaou"]);
  for (const enemy of DATA.enemies) {
    for (const key of ["id", "name", "artId", "hp", "grades", "attack", "score"]) assert.ok(enemy[key] !== undefined, `${enemy.id}.${key}`);
    assert.ok(enemy.hp > 0 && enemy.attack.baseMs > 0 && enemy.attack.perKeyMs > 0 && enemy.attack.power >= 1 && enemy.score > 0);
  }
  assert.ok(DATA.enemies.map((enemy) => enemy.hp).every((hp, i, list) => i === 0 || hp > list[i - 1]), "後ろの敵ほどHPが多い");
  const battle = E.createBattle({ mode: "battle", enemyId: "oo-suzuri" });
  assert.equal(battle.enemy.hp, 180); assert.equal(battle.enemy.attack.power, 2); assert.equal(battle.life, 5);
  assert.throws(() => E.createBattle({ mode: "battle", enemyId: "nothing" }));
});

test("1打目ではHPを減らさず、1語うちきったときにまとめてダメージを与える", () => {
  const battle = fight();
  const started = ask(battle);
  assert.deepEqual(plain(started.map((event) => event.type)), ["waveStart"]);
  assert.deepEqual(plain(ask(battle).map((event) => event.type)), []);   // waveStart は戦いの最初の1回だけ
  const hp = battle.enemy.hp;
  const keys = [correctKey(battle, 0, "に"), correctKey(battle, 1, "ぎ")];
  assert.deepEqual(plain(keys.flat().map((event) => event.type)), ["keyHit", "keyHit"]);
  assert.equal(battle.enemy.hp, hp, "途中の打鍵ではHPは減らない");
  correctKey(battle, 2, "る", "u", { wordDone: true });
  const done = E.completeQuestion(battle);
  assert.equal(battle.enemy.hp, hp - done.damage); assert.ok(done.damage > 3);
  assert.deepEqual(plain(done.events.map((event) => event.type)), ["wordHit", "comboStep"]);
  assert.equal(done.events[0].damage, done.damage); assert.equal(done.events[0].defeated, false);
  assert.equal(battle.phase, "wordGap"); assert.equal(battle.words, 1); assert.equal(battle.score, done.damage);
});

test("ダメージは、敵のゲージののこりが多いほど(早く打つほど)大きい", () => {
  const fast = fight(); ask(fast); const slow = fight(); ask(slow);
  E.tick(slow, 6000);
  assert.ok(E.completeQuestion(fast).damage > E.completeQuestion(slow).damage);
});

test("連撃: ミス・被弾なしで読めた語がつづくと増え、ミスの語で切れ、ヒントだけの語は据えおき", () => {
  const battle = fight("oo-suzuri");
  const next = (setup) => { ask(battle); setup && setup(); return E.completeQuestion(battle); };
  next(); next();
  assert.equal(battle.combo, 2);
  const hinted = next(() => E.setHint(battle, true));
  assert.equal(battle.combo, 2); assert.ok(!hinted.events.some((event) => event.type === "comboStep"));
  next(); assert.equal(battle.combo, 3);
  const comboEvent = (() => { ask(battle); return E.completeQuestion(battle).events.find((event) => event.type === "comboStep"); })();
  assert.equal(comboEvent.combo, 4); assert.equal(comboEvent.shurikenCount, 1);
  next(() => missKey(battle, 0, "に")); assert.equal(battle.combo, 0); assert.equal(battle.maxCombo, 4);
  assert.equal(E.comboTier(0), 0); assert.equal(E.comboTier(3), 1); assert.equal(E.comboTier(10), 3);
  assert.equal(E.shurikenCount(100), 5); assert.equal(E.shurikenCount(7), 2);
});

test("ミス: 被弾はしないが敵のゲージが6%進む。ミスの数もかぞえる", () => {
  const battle = fight(); ask(battle);
  const q = battle.question; assert.equal(q.intervalMs, 7000 + 900 * 6);
  const events = missKey(battle, 0, "に");
  assert.deepEqual(plain(events.map((event) => event.type)), ["miss"]); assert.equal(events[0].missCount, 1);
  assert.equal(q.elapsedMs, 0.06 * q.intervalMs); assert.equal(battle.life, 5);
  missKey(battle, 1, "ぎ"); assert.equal(q.misses, 2);
});

test("同じ単位で2回ミスすると、指ガイド(rescue)が3秒だけ出る。読みは伏せたまま", () => {
  const battle = fight(); ask(battle);
  missKey(battle, 0, "に");
  assert.equal(E.buildViewProps(battle, {}).guide.rescue, false);
  missKey(battle, 0, "に");
  let props = E.buildViewProps(battle, { session: { typed: "", rest: "nigiru", unitIndex: 0, expectedKeys: ["n"] } });
  assert.equal(props.guide.rescue, true); assert.deepEqual(plain(props.guide.expectedKeys), ["n"]);
  assert.equal(props.prompt.reading, ""); assert.deepEqual(plain(props.prompt.kanaUnits), ["", "", ""]); assert.equal(props.prompt.remainingRomaji, "");
  E.tick(battle, 2900); assert.equal(E.buildViewProps(battle, {}).guide.rescue, true);
  E.tick(battle, 200); assert.equal(E.buildViewProps(battle, {}).guide.rescue, false);
  missKey(battle, 1, "ぎ"); missKey(battle, 0, "に"); assert.equal(E.buildViewProps(battle, {}).guide.rescue, false, "単位がかわると数えなおし");
  missKey(battle, 0, "に"); assert.equal(E.buildViewProps(battle, {}).guide.rescue, true, "同じ単位でまたミスすれば、また出る");
  correctKey(battle, 0, "に"); assert.equal(E.buildViewProps(battle, {}).guide.rescue, false, "正しく打てたら消える");
});

test("時間切れの被弾: ライフが減り、連撃が切れ、読みが自動で開き、その問題ではもう攻撃しない", () => {
  const battle = fight(); battle.combo = 4; ask(battle);
  const interval = battle.question.intervalMs;
  assert.deepEqual(plain(E.tick(battle, interval - 1)), []);
  const hit = E.tick(battle, 1);
  assert.deepEqual(plain(hit.map((event) => event.type)), ["playerHit"]); assert.match(hit[0].attackId, /#1$/);
  assert.equal(battle.life, 4); assert.equal(battle.combo, 0);
  const props = E.buildViewProps(battle, { session: { typed: "", rest: "nigiru", unitIndex: 0, expectedKeys: ["n"] } });
  assert.equal(props.prompt.reading, "にぎる"); assert.deepEqual(plain(props.prompt.kanaUnits), ["に", "ぎ", "る"]);
  assert.equal(props.prompt.remainingRomaji, "nigiru"); assert.equal(props.hint.hintOpen, true); assert.equal(props.hint.canHint, false);
  assert.equal(props.clock.hidden, false); assert.equal(props.clock.attackRemainingMs, 0);
  assert.deepEqual(plain(E.tick(battle, 100000)), []); assert.equal(battle.life, 4, "同じ問題で2回目の攻撃はない");
  assert.deepEqual(plain(missKey(battle, 0, "に").map((event) => event.type)), ["miss"]);
  type(battle); const done = E.completeQuestion(battle);
  assert.equal(done.read, false); assert.equal(battle.results[0].attacked, true);
  assert.equal(done.damage, E.damageFor({ units: 3, gaugeRemaining: 0, combo: 0, hintUsed: true }), "被弾した問題のダメージは半減");
});

test("ミスでゲージが満タンになった場合も、その場で被弾する", () => {
  const battle = fight(); ask(battle); battle.question.elapsedMs = battle.question.intervalMs - 1;
  assert.deepEqual(plain(missKey(battle, 0, "に").map((event) => event.type)), ["miss", "playerHit"]);
  assert.equal(battle.life, 4);
});

test("大すずりは1回の被弾でライフ2へる。ライフ0で負け(ライフ・理由が記録される)", () => {
  const battle = fight("oo-suzuri");
  for (let i = 0; i < 3; i += 1) { ask(battle); E.tick(battle, battle.question.intervalMs); if (!battle.outcome) E.completeQuestion(battle); }
  assert.equal(battle.life, 0); assert.equal(battle.outcome, "lost"); assert.equal(battle.reason, "life"); assert.equal(E.viewState(battle), "lost");
  assert.deepEqual(plain(ask(battle)), [], "終わったあとは出題されない");
  assert.equal(E.completeQuestion(battle).damage, 0);
});

test("「ん」: ミスはゲージを進めず案内を出す。ほかの文字のミスは進める", () => {
  const word = item("本", "ほん", "g8-test-hon"); const battle = fight(); ask(battle, word);
  const q = battle.question;
  correctKey(battle, 0, "ほ", "h"); missKey(battle, 1, "ん");
  assert.equal(q.elapsedMs, 0); assert.equal(q.notice, "「ん」は n を2回"); assert.equal(q.misses, 1);
  assert.equal(E.buildViewProps(battle, {}).hint.notice, "「ん」は n を2回");
  E.tick(battle, 3001); assert.equal(q.notice, "");
  const other = fight(); ask(other, word); missKey(other, 0, "ほ"); assert.ok(other.question.elapsedMs > 0);
});

test("最後の「ん」を n 1回で止めているあいだは、ゲージを進めず、しばらくして案内を出す", () => {
  const word = item("本", "ほん", "g8-test-hon"); const battle = fight(); ask(battle, word);
  correctKey(battle, 0, "ほ", "h");
  correctKey(battle, 1, "ん", "n", { wordDone: false });
  assert.equal(battle.question.holdN, true);
  E.tick(battle, 1000); assert.equal(battle.question.elapsedMs, 0); assert.equal(battle.question.notice, "");
  E.tick(battle, 600); assert.equal(battle.question.elapsedMs, 0); assert.equal(battle.question.notice, "「ん」は n を2回");
  E.tick(battle, 100000); assert.equal(battle.life, 5, "止めているあいだは被弾しない");
  correctKey(battle, 1, "ん", "n", { wordDone: true });
  assert.equal(battle.question.holdN, false);
  E.tick(battle, 500); assert.equal(battle.question.elapsedMs, 500);
});

test("ヒント: いつでも開閉でき、いちど開いた語はダメージ半減。被弾後は閉じられない", () => {
  const battle = fight(); ask(battle);
  assert.equal(E.buildViewProps(battle, {}).hint.canHint, true); assert.equal(E.buildViewProps(battle, {}).prompt.reading, "");
  assert.equal(E.setHint(battle, true), true);
  const open = E.buildViewProps(battle, { session: { typed: "", rest: "nigiru", unitIndex: 0, expectedKeys: ["n"] } });
  assert.equal(open.prompt.reading, "にぎる"); assert.equal(open.prompt.remainingRomaji, "nigiru"); assert.equal(open.guide.guideLevel, 1); assert.deepEqual(plain(open.guide.expectedKeys), ["n"]);
  assert.equal(E.setHint(battle, false), false);
  const closed = E.buildViewProps(battle, { session: { typed: "", rest: "nigiru", unitIndex: 0, expectedKeys: ["n"] } });
  assert.equal(closed.prompt.reading, ""); assert.equal(closed.guide.guideLevel, 0); assert.deepEqual(plain(closed.guide.expectedKeys), [], "伏せているときは次のキーも見せない");
  assert.equal(battle.question.hintUsed, true);
  const done = E.completeQuestion(battle);
  assert.equal(done.damage, E.damageFor({ units: 3, gaugeRemaining: 1, combo: 0, hintUsed: true })); assert.equal(done.read, false);
  ask(battle); E.tick(battle, battle.question.intervalMs);
  assert.equal(E.setHint(battle, false), false); assert.equal(battle.question.hintOpen, true);
});

test("敵をたおす: HP0で waveClear → settle で won。スコアにたおしたボーナスとライフ加点", () => {
  const battle = fight(); battle.enemy.hp = 5;
  ask(battle); const done = E.completeQuestion(battle);
  assert.equal(done.defeated, true); assert.equal(battle.enemy.hp, 0); assert.equal(battle.phase, "waveClear"); assert.equal(E.viewState(battle), "waveClear");
  assert.equal(battle.score, done.damage + 100 + 5 * 50);
  assert.deepEqual(plain(ask(battle)), []);
  E.settle(battle); assert.equal(battle.outcome, "won"); assert.equal(E.viewState(battle), "won");
  const result = E.summary(battle);
  assert.equal(result.outcome, "won"); assert.equal(result.words, 1); assert.equal(result.lifeLeft, 5);
});

test("けいこ: 攻撃もゲージもライフ減もなく、1語1ずつ進み、20語で終わる", () => {
  const battle = fight(null, "keiko"); assert.equal(battle.enemy.maxHp, 20); assert.equal(battle.enemy.attack, null);
  ask(battle); assert.equal(battle.question.attackEnabled, false);
  assert.deepEqual(plain(E.tick(battle, 10 * 60 * 1000)), []); assert.equal(battle.life, 5);
  assert.equal(E.buildViewProps(battle, {}).clock.hidden, true); assert.equal(E.buildViewProps(battle, {}).mode, "keiko");
  assert.equal(E.buildViewProps(battle, {}).hud.remainingSeconds, null);
  for (let i = 0; i < 19; i += 1) { if (i) ask(battle); const done = E.completeQuestion(battle); assert.equal(done.damage, 1); assert.equal(done.defeated, false); }
  ask(battle); const last = E.completeQuestion(battle);
  assert.equal(last.defeated, true); assert.equal(battle.enemy.hp, 0); assert.equal(battle.phase, "waveClear");
  assert.equal(E.createBattle({ mode: "keiko", questions: 4 }).enemy.maxHp, 4);
});

test("一時停止: 止めているあいだは時間も打鍵もすすまない", () => {
  const battle = fight(); ask(battle); E.setPaused(battle, true);
  assert.equal(E.viewState(battle), "paused"); assert.deepEqual(plain(E.tick(battle, 99999)), []); assert.equal(battle.question.elapsedMs, 0);
  assert.deepEqual(plain(correctKey(battle, 0, "に")), []);
  E.setPaused(battle, false); assert.equal(E.viewState(battle), "typing"); E.tick(battle, 300); assert.equal(battle.question.elapsedMs, 300);
});

test("やめる・時間切れ: finish で終わりの種類が決まる。先に終わっていたら変えない", () => {
  const battle = fight(); ask(battle); E.finish(battle, "lost", "time");
  assert.equal(battle.outcome, "lost"); assert.equal(battle.reason, "time");
  E.finish(battle, "aborted"); assert.equal(battle.outcome, "lost");
  const other = fight(); ask(other); E.finish(other, "aborted"); assert.equal(E.viewState(other), "aborted");
});

test("上位4体は考える時間があり、さいごの一語は復習専用", () => {
  for (const enemy of DATA.enemies.slice(4)) {
    const b=fight(enemy.id), q=W.poolForEnemy(enemy)[0];
    ask(b,q);
    assert.ok(b.question.intervalMs >= 8000 + q.keys * 800);
    E.tick(b,b.question.intervalMs);
    assert.ok(b.question.revealed);
    E.finish(b,"lost","time");
    const result=E.summary(b);
    assert.equal(result.unfinished.reading,q.reading);
    assert.equal(result.words,0);
    assert.equal(result.results.length,0);
  }
});

test("まとめ: 読めなかった語(ヒント・被弾)を一覧にして、記録できる形で返す", () => {
  const battle = fight("oo-suzuri"); const a = item("握る", "にぎる", "g5-t-1"); const b = item("並行", "へいこう", "g5-t-2"); const c = item("本", "ほん", "g5-t-3");
  ask(battle, a); E.completeQuestion(battle);
  ask(battle, b); E.setHint(battle, true); E.completeQuestion(battle);
  ask(battle, c); E.tick(battle, battle.question.intervalMs); E.completeQuestion(battle);
  const result = E.summary(battle);
  assert.equal(result.words, 3); assert.deepEqual(plain(result.unread.map((entry) => entry.id)), ["g5-t-2", "g5-t-3"]);
  assert.deepEqual(plain(result.results.map((entry) => entry.read)), [true, false, false]);
  assert.equal(result.maxCombo, 1);
});

test("ビューに渡す props: 約束した形(キー名)と値の範囲がそろっている", () => {
  const battle = fight(); ask(battle);
  const props = E.buildViewProps(battle, { runId: "r1", reducedMotion: true, teacherMode: true, fingerSymbols: true, remainingSeconds: 120,
    session: { typed: "ni", rest: "giru", unitIndex: 1, expectedKeys: ["g"], isDone: false } });
  assert.deepEqual(plain(Object.keys(props).sort()), ["battleState", "clock", "comboFx", "enemy", "guide", "hint", "hud", "mode", "prompt", "reducedMotion", "runId", "teacherMode"]);
  assert.deepEqual(plain(Object.keys(props.hud).sort()), ["combo", "enemyName", "playerHp", "playerMaxHp", "remainingSeconds", "score", "stageName"]);
  assert.deepEqual(plain(Object.keys(props.enemy).sort()), ["artId", "enemyHp", "enemyId", "enemyMaxHp", "enemyName"]);
  assert.deepEqual(plain(Object.keys(props.clock).sort()), ["attackIntervalMs", "attackRemainingMs", "attackWarning", "hidden"]);
  assert.deepEqual(plain(Object.keys(props.prompt).sort()), ["currentKanji", "isDone", "kanaUnits", "questionId", "reading", "remainingRomaji", "typedRomaji", "unitCount", "unitIndex"]);
  assert.deepEqual(plain(Object.keys(props.hint).sort()), ["canHint", "hintOpen", "notice"]);
  assert.deepEqual(plain(Object.keys(props.guide).sort()), ["expectedKeys", "fingerSymbols", "guideLevel", "rescue"]);
  assert.deepEqual(plain(Object.keys(props.comboFx).sort()), ["comboTier", "shurikenCount"]);
  assert.equal(props.runId, "r1"); assert.equal(props.mode, "battle"); assert.equal(props.battleState, "typing"); assert.equal(props.reducedMotion, true); assert.equal(props.teacherMode, true);
  assert.equal(props.hud.stageName, "漢字の陣"); assert.equal(props.hud.enemyName, "すみこぞう"); assert.equal(props.hud.playerHp, 5); assert.equal(props.hud.remainingSeconds, 120);
  assert.equal(props.prompt.currentKanji, "握る"); assert.equal(props.prompt.typedRomaji, "ni"); assert.equal(props.prompt.unitIndex, 1); assert.equal(props.prompt.unitCount, 3);
  assert.equal(props.clock.attackIntervalMs, 7000 + 900 * 6); assert.equal(props.clock.hidden, false); assert.equal(props.clock.attackWarning, false);
  E.tick(battle, props.clock.attackIntervalMs * 0.75);
  assert.equal(E.buildViewProps(battle, {}).clock.attackWarning, true);
  assert.ok(["ready", "typing", "wordGap", "waveClear", "won", "lost", "paused", "aborted"].includes(props.battleState));
  const empty = E.buildViewProps(fight(), {}); assert.equal(empty.battleState, "ready"); assert.equal(empty.prompt.currentKanji, ""); assert.equal(empty.clock.hidden, false, "実戦では時計も自分のHPも出したまま");
});


test("救済は現在のかなで判定し、ダメージを半減しない", () => {
  for (const [kana,misses,assisted] of [["に",1,false],["に",2,true],["ん",2,false]]) {
    const battle=fight(), it=item("例","にん");
    ask(battle,it);
    for(let i=0;i<misses;i++) missKey(battle,kana==="ん"?1:0,kana);
    const gaugeRemaining=1-battle.question.elapsedMs/battle.question.intervalMs;
    type(battle,it);
    const done=E.completeQuestion(battle);
    assert.equal(done.read,!assisted);
    assert.equal(battle.results[0].assisted,assisted);
    assert.equal(done.damage,E.damageFor({units:2,gaugeRemaining,combo:0,hintUsed:false},DATA.damage));
  }
});

test("入力エンジンの現在単位が「ん」のときだけ救済を除外", () => {
  for (const mode of ["battle","keiko"]) for (const onN of [true,false]) {
    const b=fight("sumi-kozo",mode), q=item("判子","はんこ");
    ask(b,q);
    const input=context.InputEngine.start(q.reading,{});
    input.onEvent(ev=>E.onKey(b,{...ev,wordDone:input.isDone()}));
    for (const key of onN ? "haqqnnko" : "hannqqko") input.handleKey(key);
    assert.ok(input.isDone());
    assert.equal(b.question.misses,2);
    assert.equal(b.question.assisted,!onN);
    assert.equal(E.completeQuestion(b).read,onN);
  }
});

test("全対戦語で攻撃間隔の上限切り捨てなし", () => {
  for(const enemy of DATA.opponents()){
    const slow=DATA.paced(enemy,"slow").enemy;
    for(const q of W.poolForGrades(enemy.grades)){
      const expected=Math.round((enemy.attack.baseMs+enemy.attack.perKeyMs*q.keys)*1.8);
      assert.equal(E.attackIntervalMs(slow,q.keys),expected);
    }
  }
});

test("ゆったり 固定乱数で各200戦、36打/分・正打90%・既知70%・思考2秒", () => {
  const rates=[];
  for (const [index,enemy] of DATA.opponents().entries()) {
    const rng=W.mulberry32(20261223+index), pool=W.poolForGrades(enemy.grades);
    const options=DATA.paced(enemy,"slow");
    let wins=0;
    for(let trial=0;trial<200;trial++){
      const battle=E.createBattle(options);
      let time=0;
      const limit=options.config.battle.limitSeconds*1000;
      for(const q of W.pickQuestions(pool,{},40,{rng})){
        ask(battle,q);
        E.tick(battle,2000); time+=2000;
        if(rng()>=.7) E.setHint(battle,true);
        const session=context.InputEngine.start(q.reading,{});
        session.onEvent(event=>E.onKey(battle,{...event,wordDone:session.isDone()}));
        while(!session.isDone() && !battle.outcome && time<limit){
          const dt=60000/36;
          time+=dt; E.tick(battle,dt);
          if(time>=limit || battle.outcome) break;
          session.handleKey(rng()<.9 ? session.displayRomaji().rest[0] : "q");
        }
        if(time>=limit || battle.outcome) break;
        if(E.completeQuestion(battle).defeated){wins++;break;}
        time+=120;
      }
    }
    rates.push(wins/200);
    console.log(enemy.name,wins,"/200");
  }
  assert.ok(rates.every(rate=>rate>=.90),JSON.stringify(rates));
});
console.log(`OK kanji battle engine: ${tests} tests`);
