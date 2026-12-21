// 漢字の読みバトルの語彙まわり(js/kanji-battle-words.js・data/words/kanji-yomi.js)の単体テスト。
//   node scripts/check-kanji-battle-words.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { excludeReason } from "./build-kanji-yomi.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const context = vm.createContext({ console });
context.globalThis = context;
for (const file of ["data/romaji-data.js", "js/input-engine.js", "data/kanji-battle-data.js", "data/words/kanji-yomi.js", "js/kanji-battle-words.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const { KanjiBattleWords: W, KANJI_YOMI, KANJI_BATTLE_DATA: DATA, InputEngine } = context;
const plain = (value) => JSON.parse(JSON.stringify(value));
const day = (text) => { const [y, m, d] = text.split("-").map(Number); return new Date(y, m - 1, d); };
let tests = 0;
function test(name, fn) { fn(); tests += 1; console.log(`OK ${name}`); }

test("語彙データ: 級ごとの件数・ID・読みが正しく、入力エンジンで全語を打てる", () => {
  const grades = Object.keys(KANJI_YOMI.grades).map(Number).sort((a, b) => b - a);
  assert.deepEqual(grades, [10, 9, 8, 7, 6, 5, 4, 3, 2.5, 2, 1.5, 1]);
  const ids = new Set(); const words = new Set(); let total = 0;
  for (const grade of grades) {
    const list = KANJI_YOMI.grades[grade];
    assert.equal(list.length, KANJI_YOMI.counts[grade], `${grade}級の件数`);
    for (const [id, word, reading] of list) {
      total += 1;
      assert.equal(W.gradeOf(id),grade);
      const session = InputEngine.start(reading);
      for (const key of InputEngine.preferredRomaji(reading))
        assert.notEqual(session.handleKey(key),"miss",id);
      assert.ok(session.isDone(),id);
      assert.ok(id.startsWith(`g${grade}-yomi-`) && /-yomi-\d+$/.test(id));
      assert.ok(!ids.has(id), `ID重複 ${id}`); ids.add(id);
      assert.ok(!words.has(word), `語の重複 ${word}`); words.add(word);
      assert.match(reading, /^[ぁ-んー]+$/, `${id} ${word} の読み`);
      assert.ok(InputEngine.isTypeable(reading, "abcdefghijklmnopqrstuvwxyz-.,".split("")), `${id} ${word} が打てない`);
    }
  }
  assert.ok(total >= 4600, `語数 ${total}`);
});

test("語彙データ: 小学生に不適切な語(除外リスト)が残っていない", () => {
  for (const [grade, list] of Object.entries(KANJI_YOMI.grades)) {
    for (const [id, word] of list) assert.equal(excludeReason(word), "", `${grade}級 ${id} ${word}`);
  }
  for (const word of ["殺人", "毒薬", "犯罪", "暴力", "自殺"]) assert.notEqual(excludeReason(word), "", word);
  for (const word of ["殺", "犯す", "共犯", "見殺し"]) assert.notEqual(excludeReason(word), "", word);
  assert.equal(excludeReason("謝罪"), ""); assert.equal(excludeReason("戦争"), ""); assert.equal(excludeReason("日陰"), "");
});

test("アダプター: 読みを入力エンジンの単位に分け、かな数とキー数をつける", () => {
  const item = plain(W.toItem(["g5-yomi-0001", "並行", "へいこう"]));
  assert.equal(item.text, "へいこう"); assert.equal(item.reading, "へいこう"); assert.equal(item.word, "並行");
  assert.equal(item.kind, "kanji"); assert.equal(item.grade, 5); assert.equal(item.id, "g5-yomi-0001"); assert.equal(item.wordId, item.id);
  assert.deepEqual(item.kanaUnits, ["へ", "い", "こ", "う"]); assert.equal(item.units, 4); assert.equal(item.keys, 6); // heikou
  const youon = plain(W.toItem(["g6-x", "今日", "きょう"]));
  assert.deepEqual(youon.kanaUnits, ["きょ", "う"]); assert.equal(youon.keys, InputEngine.preferredRomaji("きょう").length);
  const small = plain(W.toItem(["g6-y", "学校", "がっこう"]));
  assert.deepEqual(small.kanaUnits, ["が", "っ", "こ", "う"]); assert.equal(W.gradeOf("g10-yomi-0001"), 10); assert.equal(W.gradeOf("x"), 0);
});

test("級別プール: 級の件数・敵ごとの級・IDから引ける", () => {
  assert.equal(W.poolForGrades([10]).length, KANJI_YOMI.counts[10]);
  assert.equal(W.poolForGrades([10, 5]).length, KANJI_YOMI.counts[10] + KANJI_YOMI.counts[5]);
  assert.equal(W.poolForGrades().length, Object.values(KANJI_YOMI.counts).reduce((a, b) => a + b, 0));
  for (const enemy of DATA.enemies) assert.ok(W.poolForEnemy(enemy).every((item) => enemy.grades.includes(item.grade)), enemy.id);
  const first = KANJI_YOMI.grades[10][0];
  assert.equal(W.byId(first[0]).word, first[1]); assert.equal(W.byId("nothing"), null);
});

test("乱数: 同じシードなら同じ並び、元の配列は変えない", () => {
  const list = Array.from({ length: 20 }, (_, i) => i);
  const a = W.shuffle(list, W.mulberry32(7)); const b = W.shuffle(list, W.mulberry32(7)); const c = W.shuffle(list, W.mulberry32(8));
  assert.deepEqual(plain(a), plain(b)); assert.notDeepEqual(plain(a), plain(c));
  assert.deepEqual(plain(a.slice().sort((x, y) => x - y)), list); assert.deepEqual(list[0], 0);
});

test("kanken移植: questionBuckets は 苦手/未練習/期日 に分け、苦手は間違いの多い順", () => {
  const pool = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
  const state = { srs: {
    "question:a": { level: 0, due: "2026-12-18", wrong: 1, seen: 1, lastRating: "wrong" },
    "question:b": { level: 1, due: "2026-12-10", wrong: 3, seen: 2, lastRating: "wrong" },
    "question:c": { level: 5, due: "2026-12-10", wrong: 0, seen: 5, lastRating: "good" },
    "question:d": { level: 5, due: "2027-01-10", wrong: 0, seen: 5, lastRating: "good" }
  } };
  const buckets = W.questionBuckets(pool, state, day("2026-12-18"));
  assert.deepEqual(plain(buckets.weak.map((q) => q.id)), ["b", "a"]);
  assert.deepEqual(plain(buckets.fresh.map((q) => q.id)), ["e"]); assert.deepEqual(plain(buckets.due.map((q) => q.id)), ["c"]);
  assert.deepEqual(plain(buckets.other.map((q) => q.id)), ["d"]); assert.equal(buckets.total, 5);
  assert.deepEqual(plain(W.selectDrillQuestions(pool, state, "mixed", 4, day("2026-12-18")).map((q) => q.id)), ["b", "e", "c", "a"]);
  assert.deepEqual(plain(W.selectDrillQuestions(pool, state, "weak", 1, day("2026-12-18")).map((q) => q.id)), ["b"]);
  assert.deepEqual(plain(W.selectDrillQuestions(pool, state, "fresh", 9, day("2026-12-18")).map((q) => q.id)), ["e"]);
  assert.equal(W.selectDrillQuestions(pool, {}, "mixed", 3).length, 3);
});

test("kanken移植: calculateNext の段と次の日(0,1,2,4,7,15,30日)", () => {
  const when = day("2026-12-18");
  let item = W.calculateNext({}, "wrong", when);
  assert.deepEqual(plain({ level: item.level, due: item.due, wrong: item.wrong }), { level: 0, due: "2026-12-18", wrong: 1 });
  const dues = [];
  for (let i = 0; i < 6; i += 1) { item = W.calculateNext(item, "good", when); dues.push(item.due); }
  assert.deepEqual(dues, ["2026-12-19", "2026-12-20", "2026-12-22", "2026-12-25", "2027-01-02", "2027-01-17"]);
  assert.equal(item.level, 6); assert.equal(W.calculateNext(item, "good", when).level, 6);
  assert.equal(W.calculateNext({ level: 3 }, "again", when).level, 3);
});

test("苦手語の記録: 読めなかった語だけが入り、読めたら段が上がり、おぼえたら消える", () => {
  const id = KANJI_YOMI.grades[8][0][0]; const other = KANJI_YOMI.grades[8][1][0];
  let weak = W.recordResults({}, [{ id, read: false }, { id: other, read: true }], day("2026-12-18"));
  assert.deepEqual(plain(weak), { [id]: [0, "2026-12-18", 1] });                // 読めた語・初めての語は記録に入れない
  weak = W.recordResults(weak, [{ id, read: false }], day("2026-12-19"));
  assert.deepEqual(plain(weak), { [id]: [0, "2026-12-19", 2] });
  weak = W.recordResults(weak, [{ id, read: true }], day("2026-12-20"));
  assert.deepEqual(plain(weak), { [id]: [1, "2026-12-21", 2] });
  weak = W.recordResults(weak, [{ id, read: true }], day("2026-12-21"));
  assert.deepEqual(plain(weak), { [id]: [2, "2026-12-23", 2] });
  weak = W.recordResults(weak, [{ id, read: true }], day("2026-12-23"));
  assert.deepEqual(plain(weak), {});                                              // DATA.srs.clearStage(3)で消える
  assert.deepEqual(plain(W.recordResults({}, [{ id: "nothing", read: false }, null], day("2026-12-18"))), {});
});

test("苦手語の記録: 上限をこえたら、まちがいの多い語を残す", () => {
  const ids = KANJI_YOMI.grades[7].slice(0, 6).map((row) => row[0]);
  let weak = {}; ids.forEach((id, index) => { for (let n = 0; n <= index; n += 1) weak = W.recordResults(weak, [{ id, read: false }], day("2026-12-18")); });
  const capped = W.recordResults(weak, [], day("2026-12-18"), { srs: { clearStage: 3, weakMax: 3 } });
  assert.deepEqual(plain(Object.keys(capped).sort()), plain(ids.slice(3).sort()));
});

test("毎回20問で全級を一巡し、未出題がなくなってから古い順に戻る", () => {
  for (const grade of W.GRADES) {
    const pool = W.poolForGrades([grade]);
    const date = day("2026-12-18"), rng = W.mulberry32(42);
    const sequence = [];
    let battle = {};
    while (sequence.length < pool.length + 20) {
      const history = W.historyOf(battle, date);
      const ids = W.pickQuestions(pool, {}, 20, {history, rng}).map(q => q.id);
      sequence.push(...ids);
      battle = W.remember(battle, ids, [], null);
    }
    assert.equal(new Set(sequence.slice(0,pool.length)).size, pool.length);
    assert.deepEqual(sequence.slice(pool.length,pool.length+20),sequence.slice(0,20));
    assert.equal(battle.seen.length,pool.length);
  }
});

test("苦手語が多くても20問中7問を分散し、待っていた語から復習", () => {
  const pool = W.poolForGrades([10]), date = day("2026-12-18");
  const seen = pool.slice(0,30).map(q => q.id).reverse();
  const weak = Object.fromEntries(seen.map(id => [id,[0,"2026-12-18",1]]));
  const history = W.historyOf({seen,weak},date);
  const ids = W.pickQuestions(pool,weak,22,{history}).slice(0,20).map(q=>q.id);
  assert.deepEqual(plain(ids.filter(id => weak[id])),plain(seen.slice(0,7)));
  for (const [i,id] of ids.entries()) assert.equal(!!weak[id], i%3===1);
});

test("出題: 件数どおり・重複なし・除外が効く・同じシードで同じ・苦手は期日がきたものを1/3まで", () => {
  const pool = W.poolForGrades([9, 8]); const date = day("2026-12-18");
  const a = W.pickQuestions(pool, {}, 30, { rng: W.mulberry32(1), date });
  const b = W.pickQuestions(pool, {}, 30, { rng: W.mulberry32(1), date });
  assert.equal(a.length, 30); assert.equal(new Set(a.map((q) => q.id)).size, 30);
  assert.deepEqual(plain(a.map((q) => q.id)), plain(b.map((q) => q.id)));
  const excluded = new Set(a.map((q) => q.id));
  const c = W.pickQuestions(pool, {}, 30, { rng: W.mulberry32(1), date, exclude: excluded });
  assert.ok(c.every((q) => !excluded.has(q.id)));
  const weakIds = pool.slice(0, 12).map((q) => q.id);
  const weak = Object.fromEntries(weakIds.map((id) => [id, [0, "2026-12-18", 2]]));
  const d = W.pickQuestions(pool, weak, 30, { rng: W.mulberry32(2), date });
  const weakPicked = d.filter((q) => weakIds.includes(q.id)).length;
  assert.equal(weakPicked, 10); assert.equal(d.length, 30); assert.equal(new Set(d.map((q) => q.id)).size, 30);
  assert.ok(d.slice(0, 3).filter((q) => weakIds.includes(q.id)).length <= 1, "苦手が先頭にかたまらない");
  const later = Object.fromEntries(weakIds.map((id) => [id, [1, "2026-12-30", 2]]));            // 期日前の苦手語は優先しない
  assert.ok(W.pickQuestions(pool, later, 30, { rng: W.mulberry32(2), date }).filter((q) => weakIds.includes(q.id)).length <= 3);
});

test("出題: プールが件数より小さくても、直前の語とつづけない", () => {
  const pool = W.poolForGrades([10]).slice(0, 4);
  const picked = W.pickQuestions(pool, {}, 10, { rng: W.mulberry32(3), date: day("2026-12-18") });
  assert.equal(picked.length, 10);
  for (let i = 1; i < picked.length; i += 1) assert.notEqual(picked[i].id, picked[i - 1].id);
});

test("かな・級の定数: 敵の級は読みデータにあり、けいこの級もそろっている", () => {
  for (const enemy of DATA.enemies) assert.ok(enemy.grades.every((grade) => W.GRADES.includes(grade)) && W.poolForEnemy(enemy).length > 100, enemy.id);
  assert.deepEqual(plain(DATA.keiko.grades), plain(W.GRADES));
  assert.equal(DATA.stageId, "battle");
});

test("銅・銀・金・虹の境界は各ボス共通で、10回以降も回数が伸びる", () => {
  for (const [count,label,next] of [[0,undefined,1],[1,"銅",3],[2,"銅",3],[3,"銀",5],[5,"金",10],[9,"金",10],[10,"虹",undefined],[21,"虹",undefined]]) {
    const p=W.victories({book:[],wins:{a:{count}}},"a");
    assert.equal(p.count,count); assert.equal(p.seal?.label,label); assert.equal(p.next?.at,next);
  }
});

test("桜印は各級10語ごと。重複や未完で増えず、制覇には全対象語が必要", () => {
  const ids = W.poolForGrades([10,9]).map(q=>q.id);
  const ten = W.poolForGrades([10]).length;
  const measure = readIds => W.progressForGrades(W.historyOf({readIds}),[10,9]);
  assert.equal(measure([...ids.slice(0,9),ids[0],ids[ten]]).flowers,0);
  assert.equal(measure(ids.slice(0,10)).flowers,1);
  assert.deepEqual(plain(measure(ids.slice(0,ten)).completeGrades),[10]);
  assert.equal(measure(ids.slice(0,-1)).complete,false);
  assert.equal(measure(ids).complete,true);
  const full = W.progressForGrades(W.historyOf({readIds:W.poolForGrades().map(q=>q.id)}), W.GRADES);
  assert.equal(full.completeGrades.length,12);
  assert.equal(full.read,4747);
  const history = W.historyOf({seen:ids, readIds:ids.slice(0,-1)});
  assert.equal(W.pickQuestions(W.poolForGrades([10,9]),{},20,{history})[0].id,ids.at(-1));
});

console.log(`OK kanji battle words: ${tests} tests`);
