// 漢字の読みバトルの語彙まわり: 入力エンジンへのアダプター、出題の選びかた、苦手語の記録。
// Kou-no1/kanken の drill-training.js(questionBuckets / selectDrillQuestions)と srs.js(calculateNext)を、
// ES Modules・fetch・localStorage なしの形に移植したもの。副作用がなく、乱数と日付は引数で渡せる。
const KanjiBattleWords = globalThis.KanjiBattleWords = (function () {
  "use strict";

  const GRADES = [10, 9, 8, 7, 6, 5, 4, 3, 2.5, 2, 1.5, 1];
  const SRS_INTERVALS = Object.freeze([0, 1, 2, 4, 7, 15, 30]);
  let byGrade = null;
  let byIdMap = null;

  // ---- アダプター: [id, 漢字の語, 読み] → TrainingManager の問題(読みをそのまま入力エンジンへ) ----
  function toItem(row) {
    const [id, word, reading] = row;
    const kanaUnits = InputEngine.segment(reading).map((unit) => unit.kana);
    return {
      id, wordId: id, word, reading, hintNote: row[3] || "",
      text: reading,                    // 入力エンジンに渡すのは読み(ひらがな)
      kind: "kanji",
      grade: gradeOf(id),
      kanaUnits,
      units: kanaUnits.length,
      keys: InputEngine.preferredRomaji(reading).length
    };
  }

  function gradeOf(id) {
    const match = /^g(\d+(?:\.5)?)-/.exec(String(id || ""));
    return match ? Number(match[1]) : 0;
  }

  function load() {
    if (byGrade) return;
    byGrade = {};
    byIdMap = new Map();
    for (const grade of GRADES) {
      byGrade[grade] = ((KANJI_YOMI.grades || {})[grade] || []).map((row) => {
        const item = toItem(row);
        byIdMap.set(item.id, item);
        return item;
      });
    }
  }

  function poolForGrades(grades) {
    load();
    return (grades || GRADES).flatMap((grade) => byGrade[grade] || []);
  }

  function byId(id) {
    load();
    return byIdMap.get(id) || null;
  }

  function poolForEnemy(enemy) {
    return poolForGrades(enemy && enemy.grades);
  }

  // ---- 乱数(テストで固定できるように) ----
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    const random = typeof rng === "function" ? rng : Math.random;
    const result = list.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  // ---- kanken/js/drill-training.js の移植(級別プール・苦手優先) ----
  function localDay(date = new Date()) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }

  function blockedIds(state = {}) {
    return new Set([...(Array.isArray(state.retryQueue) ? state.retryQueue : []), ...(Array.isArray(state.requireRelearn) ? state.requireRelearn : [])]
      .map((entry) => entry && entry.itemId).filter(Boolean));
  }

  function questionBuckets(pool, state = {}, date = new Date()) {
    const blocked = blockedIds(state);
    const today = localDay(date);
    const seen = new Set();
    const buckets = { weak: [], fresh: [], due: [], other: [], blocked: 0, total: 0 };
    for (const question of pool || []) {
      if (!question || typeof question.id !== "string" || !question.id || seen.has(question.id)) continue;
      seen.add(question.id);
      buckets.total += 1;
      const id = "question:" + question.id;
      const record = state.srs && state.srs[id];
      if (blocked.has(id)) { buckets.blocked += 1; continue; }
      if (!record || (!(Number(record.seen) > 0) && !record.lastAnsweredAt && !(Number(record.wrong) > 0) && !record.lastRating && !(Number(record.level) > 0))) {
        buckets.fresh.push(question);
        continue;
      }
      if (Number(record.level) < 5 && (Number(record.wrong) > 0 || ["wrong", "again"].includes(record.lastRating))) { buckets.weak.push(question); continue; }
      if (typeof record.due === "string" && record.due <= today) { buckets.due.push(question); continue; }
      buckets.other.push(question);
    }
    const info = (question) => (state.srs && state.srs["question:" + question.id]) || {};
    const order = (a, b) => String(info(a).lastAnsweredAt || "").localeCompare(String(info(b).lastAnsweredAt || "")) || a.id.localeCompare(b.id);
    buckets.weak.sort((a, b) => Number(["wrong", "again"].includes(info(b).lastRating)) - Number(["wrong", "again"].includes(info(a).lastRating))
      || (Number(info(b).wrong) || 0) - (Number(info(a).wrong) || 0) || order(a, b));
    buckets.due.sort((a, b) => String(info(a).due).localeCompare(String(info(b).due)) || order(a, b));
    buckets.other.sort(order);
    return buckets;
  }

  // 元の実装は件数を 5/10/20 に限っていたが、バトルでは任意の正の件数を許す。
  function selectDrillQuestions(pool, state = {}, mode = "mixed", limit = 10, date = new Date()) {
    const max = Math.max(1, Math.floor(Number(limit)) || 10);
    const buckets = questionBuckets(pool, state, date);
    if (mode === "fresh") return buckets.fresh.slice(0, max);
    if (mode === "weak") return buckets.weak.slice(0, max);
    const selected = [];
    for (let i = 0; i < Math.max(buckets.weak.length, buckets.fresh.length, buckets.due.length) && selected.length < max; i += 1) {
      for (const bucket of [buckets.weak, buckets.fresh, buckets.due]) if (bucket[i] && selected.length < max) selected.push(bucket[i]);
    }
    return [...selected, ...buckets.other.slice(0, Math.max(0, max - selected.length))].slice(0, max);
  }

  // ---- kanken/js/srs.js の calculateNext の移植(保存先なし) ----
  function addDays(date, amount) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    result.setDate(result.getDate() + amount);
    return result;
  }

  function calculateNext(item = {}, rating, answeredAt = new Date()) {
    const currentLevel = Math.min(6, Math.max(0, Number(item.level) || 0));
    let level = currentLevel;
    let intervalDays = 1;
    if (rating === "good") {
      level = Math.min(6, currentLevel + 1);
      intervalDays = SRS_INTERVALS[level];
    } else if (rating === "again") {
      intervalDays = 1;
    } else {
      level = 0;
      intervalDays = 0;
    }
    return Object.assign({}, item, {
      level,
      due: localDay(addDays(answeredAt, intervalDays)),
      wrong: (Number(item.wrong) || 0) + (rating === "wrong" ? 1 : 0),
      seen: (Number(item.seen) || 0) + 1,
      lastRating: rating
    });
  }

  // ---- 苦手語の記録(保存欄 battle.weak: { id: [段, 次の日, まちがえた回数] }) ----
  function weakToState(weak) {
    const srs = {};
    for (const [id, record] of Object.entries(weak || {})) {
      if (!Array.isArray(record)) continue;
      srs["question:" + id] = { level: Number(record[0]) || 0, due: record[1], wrong: Number(record[2]) || 0, seen: 1, lastRating: "wrong" };
    }
    return { srs };
  }

  function dueWeakIds(weak, date) {
    const today = localDay(date);
    return new Set(Object.entries(weak || {}).filter(([, record]) => Array.isArray(record) && String(record[1]) <= today).map(([id]) => id));
  }

  // 履歴は最終出題が古い順。旧版の苦手語も出題済みとして扱う。
  function historyOf(battle, date = new Date()) {
    const weak = battle.weak || {};
    const due = dueWeakIds(weak, date);
    for (const id of battle.pending || []) due.add(id);
    const order = new Map();
    const ids = [...(battle.readIds || []), ...Object.keys(weak), ...(battle.pending || []), ...(battle.seen || [])];
    for (const [index, id] of ids.entries()) {
      order.delete(id);
      order.set(id, index);
    }
    return {order, due, read: new Set(battle.readIds || [])};
  }

  // 級ごとに10語で桜印。最後の端数は「制覇」の目標にする。
  function progressForGrades(history, grades) {
    let read = 0, total = 0, seen = 0, due = 0, flowers = 0;
    const completeGrades = [];
    for (const grade of grades) {
      const pool = poolForGrades([grade]);
      let count = 0;
      for (const {id} of pool) {
        if (history.read.has(id)) count++;
        if (history.order.has(id)) seen++;
        if (history.due.has(id)) due++;
      }
      if (pool.length && pool.length === count) completeGrades.push(grade);
      flowers += Math.floor(count / 10);
      total += pool.length;
      read += count;
    }
    return {read, total, seen, due, flowers, completeGrades, complete: total > 0 && read === total};
  }

  const seals = [
    {at:1, label:"銅", color:"bronze"}, {at:3, label:"銀", color:"silver"},
    {at:5, label:"金", color:"gold"}, {at:10, label:"虹", color:"rainbow"}
  ];

  function victories(battle, enemyId) {
    const stored = battle.wins?.[enemyId];
    const legacy = !stored && battle.book.includes(enemyId);
    const count = stored ? stored.count : legacy ? 1 : 0;
    const next = seals.find(seal => count < seal.at);
    return {count, atLeast: !!(legacy || stored?.atLeast), next,
      seal: seals.filter(seal => count >= seal.at).pop()};
  }

  // 予備の問題は含めず、実際に見た語だけを末尾へ。未完了は正誤に含めない。
  function remember(battle, shown, results, unfinished) {
    const seen = new Set(historyOf(battle).order.keys());
    const pending = new Set(battle.pending || []);
    for (const id of shown) {
      seen.delete(id);
      seen.add(id);
    }
    const readIds = new Set(battle.readIds || []);
    for (const entry of results) {
      pending.delete(entry.id);
      if (entry.read && byId(entry.id)) readIds.add(entry.id);
    }
    if (unfinished) pending.add(unfinished);
    return {seen: [...seen], pending: [...pending], readIds: [...readIds]};
  }

  // 期日が来た復習を3問に1問ほど混ぜ、未出題 → 古い既出 → 予備の順に補う。
  function pickQuestions(pool, weak, count, options = {}) {
    const rng = options.rng;
    const exclude = new Set(options.exclude || []);
    const ratio = Number.isFinite(options.weakRatio) ? options.weakRatio : (KANJI_BATTLE_DATA.battle.weakRatio || 0);
    const {order, due, read} = options.history || historyOf({weak}, options.date);
    const fresh = [], review = [], missed = [], past = [], later = [];
    for (const item of pool || []) {
      if (exclude.has(item.id)) continue;
      exclude.add(item.id);
      if (due.has(item.id)) review.push(item);
      else if (!order.has(item.id)) fresh.push(item);
      else if (weak?.[item.id]) later.push(item);
      else if (!read.has(item.id)) missed.push(item);
      else past.push(item);
    }
    const oldest = (a,b) => order.get(a.id) - order.get(b.id);
    review.sort(oldest);
    const weakQueue = review.splice(0, Math.ceil(count * ratio));
    const freshQueue = shuffle(fresh, rng).concat(missed.sort(oldest), past.sort(oldest), review, later.sort(oldest));
    const picked = [];
    for (let i = 0; picked.length < count && (weakQueue.length || freshQueue.length); i += 1) {
      const useWeak = weakQueue.length && (i % 3 === 1 || !freshQueue.length);
      picked.push(useWeak ? weakQueue.shift() : freshQueue.shift());
    }
    // プールが件数より小さいときは、直前の語とつづかないようにならべなおして足りるまでくりかえす。
    for (let round = 0; picked.length < count && pool && pool.length && round < count + 2; round += 1) {
      for (const item of shuffle(pool, rng)) {
        if (picked.length >= count) break;
        if (pool.length > 1 && picked.length && picked[picked.length - 1].id === item.id) continue;
        picked.push(item);
      }
    }
    return picked;
  }

  // results: [{ id, read }]。read=false(ヒントを開いた・攻撃を受けた)は記録に入れ、
  // read=true で記録にある語は段を上げ、clearStage に届いたら記録から消す。
  function recordResults(weak, results, date = new Date(), options = {}) {
    const srs = options.srs || KANJI_BATTLE_DATA.srs;
    const next = Object.assign({}, weak || {});
    for (const result of results || []) {
      if (!result || typeof result.id !== "string" || !byId(result.id)) continue;
      const before = Array.isArray(next[result.id]) ? next[result.id] : null;
      if (!result.read) {
        const item = calculateNext(before ? { level: before[0], wrong: before[2] } : {}, "wrong", date);
        next[result.id] = [item.level, item.due, item.wrong];
      } else if (before) {
        const item = calculateNext({ level: before[0], wrong: before[2] }, "good", date);
        if (item.level >= srs.clearStage) delete next[result.id];
        else next[result.id] = [item.level, item.due, item.wrong];
      }
    }
    const entries = Object.entries(next);
    if (entries.length <= srs.weakMax) return next;
    entries.sort((a, b) => b[1][2] - a[1][2] || String(b[1][1]).localeCompare(String(a[1][1])));
    return Object.fromEntries(entries.slice(0, srs.weakMax));
  }

  return {
    GRADES, SRS_INTERVALS, toItem, gradeOf, poolForGrades, poolForEnemy, byId,
    mulberry32, shuffle, localDay, questionBuckets, selectDrillQuestions, calculateNext,
    weakToState, historyOf, progressForGrades, victories, remember, pickQuestions, recordResults
  };
})();
