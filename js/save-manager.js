const SaveManager = globalThis.SaveManager = (function () {
  "use strict";

  const STORAGE_KEY = "nindaDoSaveV1";
  const DAN_ORDER = ["none", "genin", "chunin", "jonin", "tokujonin", "kage"];
  const CODE_ALPHABET = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみ";
  const memoryStorage = {};
  let teacherPace = null;
  let syncAdapter = null;
  let memoryOnly = false;
  let storageWarning = "";
  let loadFailed = false;
  // ensure() が一時記録を作った後も、復元するまで元の文字列を保持。
  let damaged = null;
  function brokenKey(number) {
    return STORAGE_KEY + ".broken" + (number === 1 ? "" : "." + number);
  }

  // 本記録がメモリ保存中でも、端末に退避済みの原文を参照する。
  function brokenNumbers() {
    if (!isTeacherMode()) return [];
    const numbers = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const n = key === brokenKey(1) ? 1 : Number(key?.split(".").pop());
        if (Number.isSafeInteger(n) && n > 0 && key === brokenKey(n)) numbers.push(n);
      }
    } catch { return []; }
    return numbers.sort((a, b) => a - b);
  }

  function brokenText(number) {
    if (!isTeacherMode() || !Number.isSafeInteger(number) || number < 1) return null;
    try { return localStorage.getItem(brokenKey(number)); }
    catch { return null; }
  }

  function protectOriginal() {
    if (damaged === null) return true;
    try {
      for (let number = 1; ; number++) {
        const key = brokenKey(number);
        const previous = localStorage.getItem(key);
        if (previous === damaged) break;
        if (previous !== null) continue;
        localStorage.setItem(key, damaged);
        if (localStorage.getItem(key) !== damaged) throw new Error("退避を確認できません");
        break;
      }
      damaged = null;
      return true;
    } catch {
      memoryOnly = true;
      storageWarning = "まえの記録をのこしました。今の記録はとじる前にバックアップしてね。";
      return false;
    }
  }

  function now() {
    return Date.now();
  }

  function todayJst(offset) {
    const date = new Date(now() + (offset || 0) + 9 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
  }

  function yesterdayJst() {
    return todayJst(-24 * 60 * 60 * 1000);
  }

  function defaultSave(name, startStage) {
    return {
      v: 1,
      name: sanitizeName(name || "しのびまる"),
      createdAt: now(),
      currentStage: startStage || "nyumon1",
      unlockedStage: startStage || "nyumon1",
      practicedStages: [],
      practicedDans: [],
      clearedStages: [],
      dan: "none",
      scrolls: [],
      nicknames: [],
      equippedNickname: "",
      totals: { keys: 0, correct: 0, miss: 0, words: 0 },
      keyStats: {},
      unitStats: {},
      confusions: {},
      tomoshibi: { lit: {}, dark: [] },
      learning: LearningManager.emptyState(),
      game: NinjaGameManager.emptyProgress(),
      garden: { selected: "", growth: {} },
      battle: { v: 1, weak: {}, best: {}, book: [] },
      examAttempts: {},
      weakTargets: [],
      best: { shippuScore: 0, kpm: 0, rhythm: "—", combo: 0, banzuke: {}, courier: {}, lanternCourier: {} },
      streak: { last: "", days: 0 },
      settings: { battlePace: "normal", se: true, voice: true, display: "night", teacherMode: false, kanjiDisplay: true, textSize: "normal", lineSpacing: "normal", fingerSymbols: false, reduceMotion: false },
      eventLog: []
    };
  }

  function sanitizeName(name) {
    const safe = String(name || "しのびまる").replace(/[^\u3040-\u30ffA-Za-z0-9ー_-]/g, "").slice(0, 10);
    return safe || "しのびまる";
  }

  function gardenPlants() {
    return typeof GARDEN_DATA !== "undefined" ? GARDEN_DATA.plants : [];
  }

  function normalizeGarden(value) {
    const garden = { selected: "", growth: {} };
    if (!value || typeof value !== "object" || Array.isArray(value)) return garden;
    const growth = value.growth && typeof value.growth === "object" && !Array.isArray(value.growth) ? value.growth : {};
    for (const { id, stages } of gardenPlants()) {
      if (value.selected === id) garden.selected = id;
      if (value.selected !== id && !Object.prototype.hasOwnProperty.call(growth, id)) continue;
      const stage = growth[id];
      garden.growth[id] = Number.isFinite(stage) ? Math.max(0, Math.min(stages.length - 1, Math.floor(stage))) : 0;
    }
    return garden;
  }

  // 漢字の陣の保存欄。苦手記録と、任意の出題順・未完了の復習候補を保持する。
  //   weak: { 語ID: [段 0〜6, 次に出す日, まちがえた回数] }  best: { 敵ID: 最高スコア }  book: [たおした敵のID]
  function normalizeBattle(value) {
    const battle = { v: 1, weak: {}, best: {}, book: [] };
    if (!value || typeof value !== "object" || Array.isArray(value)) return battle;
    const data = typeof KANJI_BATTLE_DATA !== "undefined" ? KANJI_BATTLE_DATA : null;
    const enemyIds = data ? data.opponents().map((enemy) => enemy.id) : [];
    const weakMax = data ? data.srs.weakMax : 200;
    const weak = value.weak && typeof value.weak === "object" && !Array.isArray(value.weak) ? value.weak : {};
    for (const [id, record] of Object.entries(weak)) {
      if (Object.keys(battle.weak).length >= weakMax) break;
      if (!/^g(10|[1-9]|[12]\.5)-yomi-\d{1,10}$/.test(id) || !Array.isArray(record) || record.length !== 3) continue;
      const [level, due, wrong] = record;
      if (!Number.isInteger(level) || level < 0 || level > 6 || !/^\d{4}-\d{2}-\d{2}$/.test(due) || !Number.isInteger(wrong) || wrong < 1) continue;
      battle.weak[id] = [level, due, Math.min(wrong, 999)];
    }
    for (const key of ["seen", "pending", "readIds"]) {
      if (!Array.isArray(value[key])) continue;
      const ids = value[key].slice(-6000).filter(id => typeof id === "string" && /^g(10|[1-9]|[12]\.5)-yomi-\d{1,10}$/.test(id));
      if (ids.length) battle[key] = [...new Set(ids)];
    }
    const best = value.best && typeof value.best === "object" && !Array.isArray(value.best) ? value.best : {};
    for (const [id, score] of Object.entries(best)) {
      if (enemyIds.includes(id) && Number.isSafeInteger(score) && score >= 0) battle.best[id] = score;
    }
    battle.book = Array.isArray(value.book) ? [...new Set(value.book.filter((id) => enemyIds.includes(id)))] : [];
    // 旧版は撃破済みかどうかだけ。回数が分からないときは確実に言える下限を保つ。
    for (const id of battle.book) {
      const win = value.wins?.[id];
      if (!Number.isSafeInteger(win?.count) || win.count < 1) continue;
      battle.wins ||= {};
      battle.wins[id] = {count: win.count, atLeast: win.atLeast === true};
    }
    return battle;
  }

  function load() {
    const raw = storageGet(STORAGE_KEY);
    try {
      if (raw == null) return null;
      const data = normalize(JSON.parse(raw));
      loadFailed = false;
      return data;
    } catch (error) {
      storageWarning = "記録をよめません。バックアップからもどすか、あいことばをつかってね。";
      if (!memoryOnly) damaged = raw;
      loadFailed = true;
      console.warn("SaveManager.load failed", error);
      return null;
    }
  }

  function normalize(save) {
    if (!save || typeof save !== "object" || Array.isArray(save) || save.v !== 1) throw new Error("セーブの形式がちがいます");
    const base = defaultSave(save && save.name, save && save.currentStage);
    const defaultTotals = Object.assign({}, base.totals);
    const defaultBest = Object.assign({}, base.best);
    const defaultSettings = Object.assign({}, base.settings);
    const defaultStreak = Object.assign({}, base.streak);
    const merged = Object.assign(base, save || {});
    merged.totals = Object.assign({}, defaultTotals, save && save.totals || {});
    merged.best = Object.assign({}, defaultBest, save && save.best || {});
    merged.best.banzuke = Object.assign({}, defaultBest.banzuke, save && save.best && save.best.banzuke || {});
    merged.settings = Object.assign({}, defaultSettings, save && save.settings || {});
    merged.streak = Object.assign({}, defaultStreak, save && save.streak || {});
    merged.eventLog = Array.isArray(merged.eventLog) ? merged.eventLog.slice(-200) : [];
    merged.practicedStages = Array.isArray(merged.practicedStages) ? merged.practicedStages : [];
    merged.practicedDans = Array.isArray(merged.practicedDans) ? merged.practicedDans.filter((id) => DAN_ORDER.includes(id) && id !== "none") : [];
    merged.clearedStages = Array.isArray(merged.clearedStages) ? merged.clearedStages : [];
    merged.scrolls = Array.isArray(merged.scrolls) ? merged.scrolls : [];
    merged.nicknames = Array.isArray(merged.nicknames) ? merged.nicknames : [];
    merged.keyStats = merged.keyStats || {};
    const stageIds = CURRICULUM_DATA.stages.map((stage) => stage.id);
    const { lit, dark } = merged.tomoshibi || {};
    merged.tomoshibi = {
      lit: Object.fromEntries(stageIds.filter(id => Number.isSafeInteger(lit?.[id]) && lit[id] > 0).map(id => [id, lit[id]])),
      dark: stageIds.filter(id => Array.isArray(dark) && dark.includes(id) && Number.isSafeInteger(lit?.[id]) && lit[id] >= 3)
    };
    const number = (value) => Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
    merged.name = sanitizeName(merged.name);
    merged.createdAt = number(merged.createdAt) || now();
    merged.currentStage = stageIds.includes(merged.currentStage) ? merged.currentStage : "nyumon1";
    ["practicedStages", "clearedStages"].forEach((key) => { merged[key] = [...new Set(merged[key].filter((id) => stageIds.includes(id)))]; });
    merged.scrolls = [...new Set(merged.scrolls.filter((id) => JUTSU_DATA.some((item) => item.id === id)))];
    merged.nicknames = [...new Set(merged.nicknames.filter((id) => NICKNAME_DATA.some((item) => item.id === id)))];
    merged.equippedNickname = merged.nicknames.includes(merged.equippedNickname) ? merged.equippedNickname : "";
    merged.dan = DAN_ORDER.includes(merged.dan) ? merged.dan : "none";
    if (!Array.isArray(save.practicedDans) && merged.dan !== "none" && Array.isArray(save.practicedStages)
      && save.practicedStages.some((id) => ["jissen", "banzuke"].includes(id))) addUnique(merged.practicedDans, merged.dan);
    const frontier = [merged.currentStage, merged.unlockedStage, ...merged.practicedStages, ...merged.clearedStages.map(nextStageId)]
      .filter((id) => stageIds.includes(id)).sort((a, b) => stageIds.indexOf(b) - stageIds.indexOf(a))[0];
    merged.unlockedStage = frontier || merged.currentStage;
    Object.keys(defaultTotals).forEach((key) => { merged.totals[key] = number(merged.totals[key]); });
    ["shippuScore", "kpm", "combo"].forEach((key) => { merged.best[key] = number(merged.best[key]); });
    merged.best.rhythm = ["—", "乱", "並", "静", "不動"].includes(merged.best.rhythm) ? merged.best.rhythm : "—";
    merged.best.banzuke = Object.fromEntries(Object.entries(merged.best.banzuke).filter(([id, record]) =>
      RANK_DATA.banzuke.courses.some((course) => course.id === id) && record && Number.isFinite(record.score) && record.score >= 0
      && RANK_DATA.banzuke.tierOrder.includes(record.tier) && /^\d{4}-\d{2}-\d{2}$/.test(record.date || "")));
    merged.settings.battlePace = merged.settings.battlePace === "slow" ? "slow" : "normal";
    merged.settings.display = merged.settings.display === "light" ? "light" : "night";
    ["se", "voice", "teacherMode", "kanjiDisplay", "fingerSymbols", "reduceMotion"].forEach((key) => { merged.settings[key] = typeof merged.settings[key] === "boolean" ? merged.settings[key] : defaultSettings[key]; });
    merged.settings.textSize = merged.settings.textSize === "large" ? "large" : "normal";
    merged.settings.lineSpacing = merged.settings.lineSpacing === "wide" ? "wide" : "normal";
    merged.learning = LearningManager.normalizeState(save.learning);
    merged.game = NinjaGameManager.normalizeProgress(save.game);
    merged.garden = normalizeGarden(save.garden);
    merged.battle = normalizeBattle(save.battle);
    const rules = globalThis.KANJI_BATTLE_DATA;
    if (rules && !merged.settings.teacherMode) {
      if (rules.honors(merged.battle).outfit) {
        for (const slot of ["head","belt","bag"]) addUnique(merged.game.owned, slot+"-hachiyo");
      }
      if (rules.mastered(merged.battle)) addUnique(merged.nicknames, "kanji-god");
    }
    merged.unitStats = Object.fromEntries(Object.entries(save.unitStats || {}).filter(([unit, stat]) =>
      (ROMAJI_TABLE[unit] || FINGER_DATA.keys[unit]) && stat && typeof stat === "object").map(([unit, stat]) =>
      [unit, { attempts: number(stat.attempts), misses: Math.min(number(stat.attempts), number(stat.misses)) }]));
    merged.confusions = Object.fromEntries(Object.entries(save.confusions || {}).filter(([pair]) =>
      /^[a-z.,-]>[a-z.,-]$/.test(pair) && FINGER_DATA.keys[pair[0]] && FINGER_DATA.keys[pair[2]])
      .map(([pair, count]) => [pair, number(count)]));
    merged.best.courier = Object.fromEntries(Object.entries(save.best && save.best.courier || {}).filter(([id, record]) =>
      GAME_DATA.courses.some((course) => course.id === id) && record && Number.isFinite(record.score) && record.score >= 0
      && Number.isInteger(record.words) && record.words >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(record.date || "")));
    const lantern = merged.best.lanternCourier;
    merged.best.lanternCourier = lantern && typeof lantern === "object" && !Array.isArray(lantern)
      ? Object.fromEntries(Object.entries(lantern).filter(([id, delivered]) => isCourierCourse(id) && isDeliveryBest(delivered)))
      : {};
    merged.streak = { last: /^\d{4}-\d{2}-\d{2}$/.test(merged.streak.last || "") ? merged.streak.last : "", days: number(merged.streak.days) };
    merged.keyStats = Object.fromEntries(Object.entries(merged.keyStats).filter(([key, stat]) => FINGER_DATA.keys[key] && stat && typeof stat === "object")
      .map(([key, stat]) => [key, { attempts: number(stat.attempts), misses: Math.min(number(stat.misses), number(stat.attempts)), sumLatency: number(stat.sumLatency), recent: Array.isArray(stat.recent) ? stat.recent.filter((hit) => typeof hit === "boolean").slice(-20) : [] }]));
    merged.examAttempts = Object.fromEntries(Object.entries(save.examAttempts || {}).filter(([id]) => DAN_ORDER.includes(id)).map(([id, count]) => [id, number(count)]));
    merged.weakTargets = Array.isArray(save.weakTargets) ? [...new Set(save.weakTargets.filter((key) => FINGER_DATA.keys[key]))] : [];
    merged.eventLog = merged.eventLog.filter((entry) => entry && Number.isFinite(entry.ts) && typeof entry.type === "string");
    return merged;
  }

  function save(next, options) {
    const current = load();
    if (isTeacherMode(current) && !(options && options.allowTeacherWrite)) return current;
    if (isTeacherMode(current)) next = Object.assign({}, current, { settings: next.settings });
    if (options?.restore) {
      // 読み出せなかった端末でも、確認せずに書き戻さない。
      if (memoryOnly && damaged === null) {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw !== null) {
            try { normalize(JSON.parse(raw)); } catch { damaged = raw; }
          }
          memoryOnly = false;
        } catch { memoryOnly = true; }
      }
      if (damaged !== null && protectOriginal()) memoryOnly = false;
    } else if (damaged !== null) memoryOnly = true;
    storageSet(STORAGE_KEY, JSON.stringify(normalize(next)));
    return next;
  }

  function ensure(name, startStage) {
    const existing = load();
    if (existing) return existing;
    if (loadFailed) memoryOnly = true;
    const created = defaultSave(name, startStage);
    return save(created);
  }

  function create(name, startStage) {
    const created = defaultSave(name, startStage);
    return save(created, { restore: true });
  }

  function isTeacherMode(saveData) {
    const data = saveData || load();
    return !!(data && data.settings && data.settings.teacherMode);
  }

  function update(mutator, options) {
    const current = ensure();
    if (isTeacherMode(current) && !(options && options.allowTeacherWrite)) return current;
    mutator(current);
    return save(current, options);
  }

  function addUnique(list, id) {
    if (id && !list.includes(id)) list.push(id);
  }

  function logEvent(type, data) {
    return update((saveData) => {
      appendEvent(saveData, type, data);
    });
  }

  function appendEvent(saveData, type, data) {
    const entry = Object.assign({}, data || {}, { ts: now(), type });
    saveData.eventLog.push(entry);
    saveData.eventLog = saveData.eventLog.slice(-200);
    if (syncAdapter && typeof syncAdapter.onEvent === "function") {
      try { Promise.resolve(syncAdapter.onEvent(JSON.parse(JSON.stringify(entry)))).catch((error) => console.warn("syncAdapter.onEvent failed", error)); }
      catch (error) { console.warn("syncAdapter.onEvent failed", error); }
    }
  }

  function flush() {
    if (!syncAdapter || typeof syncAdapter.flush !== "function") return;
    try { Promise.resolve(syncAdapter.flush()).catch((error) => console.warn("syncAdapter.flush failed", error)); }
    catch (error) { console.warn("syncAdapter.flush failed", error); }
  }

  function updateStreak(saveData) {
    if (isTeacherMode(saveData)) return saveData.streak.days;
    const today = todayJst();
    if (saveData.streak.last === today) return saveData.streak.days;
    saveData.streak.days = saveData.streak.last === yesterdayJst() ? saveData.streak.days + 1 : 1;
    saveData.streak.last = today;
    return saveData.streak.days;
  }

  function markPracticed(stageId) {
    return update((saveData) => {
      if (DAN_ORDER.includes(stageId) && stageId !== "none") addUnique(saveData.practicedDans, stageId);
      else if (CURRICULUM_DATA.stages.some((stage) => stage.id === stageId)) addUnique(saveData.practicedStages, stageId);
      updateStreak(saveData);
    });
  }

  function mergeKeyStats(saveData, stats) {
    if (isTeacherMode(saveData)) return;
    for (const [key, value] of Object.entries(stats || {})) {
      if (!saveData.keyStats[key]) saveData.keyStats[key] = { attempts: 0, misses: 0, sumLatency: 0, recent: [] };
      saveData.keyStats[key].attempts += value.attempts || 0;
      saveData.keyStats[key].misses += value.misses || 0;
      saveData.keyStats[key].sumLatency += value.sumLatency || 0;
      saveData.keyStats[key].recent = (saveData.keyStats[key].recent || []).concat(value.recent || []).slice(-20);
    }
  }

  function addSessionSummary(stageId, summary, itemCount, options) {
    return update((saveData) => {
      // The road records typing evidence only, outside the lesson/reward pipeline.
      if (stageId === "tomoshibi") {
        mergeKeyStats(saveData, summary.keyStats);
        Object.entries(summary.confusions || {}).forEach(([pair, count]) => {
          saveData.confusions[pair] = (saveData.confusions[pair] || 0) + count;
        });
        const id = options?.litStage;
        if (id && stageUnlocked(id, saveData)) {
          const road = saveData.tomoshibi;
          road.lit[id] = Math.min(Number.MAX_SAFE_INTEGER, (road.lit[id] || 0) + 1);
          if (options.unguided) addUnique(road.dark, id);
        }
        return;
      }
      saveData.totals.keys += summary.correct + summary.miss;
      saveData.totals.correct += summary.correct;
      saveData.totals.miss += summary.miss;
      saveData.totals.words += itemCount || 0;
      if (!(options && options.partial) && summary.mode === "jissen" && summary.kpm) saveData.best.kpm = Math.max(saveData.best.kpm || 0, Math.round(summary.kpm));
      if (summary.rhythm && summary.rhythm !== "—") saveData.best.rhythm = betterRhythm(saveData.best.rhythm, summary.rhythm);
      if (summary.maxCombo) saveData.best.combo = Math.max(saveData.best.combo || 0, summary.maxCombo);
      mergeKeyStats(saveData, summary.keyStats);
      Object.entries(summary.unitStats || {}).forEach(([unit, value]) => {
        const stat = saveData.unitStats[unit] || (saveData.unitStats[unit] = { attempts: 0, misses: 0 });
        stat.attempts += value.attempts; stat.misses += value.misses;
      });
      Object.entries(summary.confusions || {}).forEach(([pair, count]) => { saveData.confusions[pair] = (saveData.confusions[pair] || 0) + count; });
      if (!(options && options.partial) && CURRICULUM_DATA.stages.some((stage) => stage.id === stageId)) addUnique(saveData.practicedStages, stageId);
      const practicedHits = options && options.event ? options.event.correct + options.event.miss : summary.correct + summary.miss;
      if (!(options && options.partial) && practicedHits > 0 && ["jissen", "banzuke"].includes(stageId) && saveData.dan !== "none") addUnique(saveData.practicedDans, saveData.dan);
      if (summary.correct + summary.miss > 0) updateStreak(saveData);
      MetricsEngine.weakKeys(saveData.keyStats, 5).filter((item) => item.missRate > 0.1).forEach((item) => addUnique(saveData.weakTargets, item.key));
      if (options && options.event) {
        const event = options.event;
        LearningManager.applySession(saveData, event, todayJst());
        NinjaGameManager.applyRewards(saveData, event);
        const growth = !options.partial && options.growsGarden && event.completed && event.correct > 0
          ? advanceGarden(saveData.garden) : null;
        if (growth) event.gardenGrowth = growth;
        else delete event.gardenGrowth;
        appendEvent(saveData, "session_end", event);
      }
    });
  }

  function betterRhythm(current, next) {
    const order = ["—", "乱", "並", "静", "不動"];
    return order.indexOf(next) > order.indexOf(current || "—") ? next : current || next;
  }

  function nextStageId(stageId) {
    const index = CURRICULUM_DATA.stages.findIndex((stage) => stage.id === stageId);
    const next = CURRICULUM_DATA.stages[index + 1];
    return next ? next.id : stageId;
  }

  function grantStageClear(stageId, result) {
    return update((saveData) => {
      const stage = CURRICULUM_DATA.stages.find((item) => item.id === stageId);
      addUnique(saveData.clearedStages, stageId);
      function award(id) {
        if (saveData.scrolls.includes(id)) return;
        addUnique(saveData.scrolls, id);
        appendEvent(saveData, "scroll_get", { id });
      }
      if (stage) stage.jutsu.forEach(award);
      if (stageId === "kyu1") {
        if (saveData.dan === "none") saveData.dan = "genin";
        award("shippu");
      }
      if (!saveData.equippedNickname && saveData.nicknames.length) saveData.equippedNickname = saveData.nicknames[0];
      const next = stageId === "kyu1" ? "kyu1" : nextStageId(stageId);
      const order = CURRICULUM_DATA.stages.map((item) => item.id);
      if (order.indexOf(next) > order.indexOf(saveData.unlockedStage)) saveData.unlockedStage = next;
      saveData.currentStage = saveData.unlockedStage;
      appendEvent(saveData, "kyu_pass", Object.assign({ id: stageId }, result || {}));
    });
  }

  function grantDan(danId, result) {
    return update((saveData) => {
      const before = SaveManager.DAN_ORDER.indexOf(saveData.dan || "none");
      const after = SaveManager.DAN_ORDER.indexOf(danId);
      if (after > before) saveData.dan = danId;
      appendEvent(saveData, "dan_pass", Object.assign({ id: danId }, result || {}));
    });
  }

  function updateBanzukeBest(courseId, result) {
    const current = ensure();
    const previous = current.best && current.best.banzuke ? current.best.banzuke[courseId] : null;
    const next = {
      score: Math.max(0, Math.round(result && result.score || 0)),
      tier: result && result.tier || "無位",
      date: result && result.date || todayJst()
    };
    if (isTeacherMode(current)) return { updated: false, best: previous || null };
    const shouldUpdate = !previous || next.score > (previous.score || 0);
    if (!shouldUpdate) return { updated: false, best: previous };
    const saved = update((saveData) => {
      if (!saveData.best.banzuke) saveData.best.banzuke = {};
      saveData.best.banzuke[courseId] = next;
    });
    return { updated: true, best: saved.best.banzuke[courseId] };
  }

  function reset() {
    if (isTeacherMode()) return false;
    storageRemove(STORAGE_KEY);
    return true;
  }

  function storageGet(key) {
    if (memoryOnly) return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null;
    try {
      if (typeof localStorage !== "undefined") return localStorage.getItem(key);
    } catch (error) {
      memoryOnly = true;
      storageWarning = "この端末では記録を保存できません。ページをとじる前に、バックアップをとってね。";
    }
    return Object.prototype.hasOwnProperty.call(memoryStorage, key) ? memoryStorage[key] : null;
  }

  function storageSet(key, value) {
    memoryStorage[key] = String(value);
    if (memoryOnly) return;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(key, value);
        storageWarning = "";
        return;
      }
    } catch (error) {
      memoryOnly = true;
      storageWarning = "この端末では記録を保存できません。ページをとじる前に、バックアップをとってね。";
    }
    memoryStorage[key] = String(value);
  }

  function storageRemove(key) {
    delete memoryStorage[key];
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(key);
        return;
      }
    } catch (error) {
      // Fall through to memory storage when browser privacy policy blocks localStorage.
    }
    delete memoryStorage[key];
  }

  function battlePace(record) {
    return (isTeacherMode(record) && teacherPace) || record.settings.battlePace;
  }

  function setSetting(key, value) {
    if (key === "teacherMode") teacherPace = null;
    if (key === "battlePace" && isTeacherMode()) {
      teacherPace = value === "slow" ? "slow" : "normal";
      return load();
    }
    return update((saveData) => {
      if (key === "battlePace") saveData.settings.battlePace = value === "slow" ? "slow" : "normal";
      else if (key === "display") saveData.settings.display = value === "light" ? "light" : "night";
      else if (key === "textSize") saveData.settings.textSize = value === "large" ? "large" : "normal";
      else if (key === "lineSpacing") saveData.settings.lineSpacing = value === "wide" ? "wide" : "normal";
      else if (key === "teacherMode") saveData.settings.teacherMode = !!value;
      else saveData.settings[key] = !!value;
    }, { allowTeacherWrite: true });
  }

  function setEquippedNickname(id) {
    return update((saveData) => {
      if (saveData.nicknames.includes(id)) saveData.equippedNickname = id;
    });
  }

  function selectGardenPlant(id) {
    if (!gardenPlants().some((plant) => plant.id === id)) return null;
    const current = ensure();
    const garden = current.garden;
    if (isTeacherMode(current) || garden.selected === id) return null;
    garden.selected = id;
    garden.growth[id] = garden.growth[id] || 0;
    save(current);
    return { id, stage: garden.growth[id] };
  }

  function advanceGarden(garden) {
    const { selected: id, growth } = garden;
    const plant = gardenPlants().find((item) => item.id === id);
    if (!plant || growth[id] >= plant.stages.length - 1) return null;
    const stage = ++growth[id];
    return { id, stage };
  }

  function grantNickname(id) {
    return update((saveData) => {
      if (saveData.nicknames.includes(id)) return;
      addUnique(saveData.nicknames, id);
      if (!saveData.equippedNickname) saveData.equippedNickname = id;
      appendEvent(saveData, "nickname_get", { id });
    });
  }

  function exportCode(saveData) {
    const data = normalize(saveData || ensure());
    const stageIndex = Math.max(0, CURRICULUM_DATA.stages.findIndex((stage) => stage.id === data.currentStage));
    const danIndex = Math.max(0, DAN_ORDER.indexOf(data.dan || "none"));
    const scrollMask = maskFromIds(JUTSU_DATA.map((item) => item.id), data.scrolls);
    const nicknameMask = maskFromIds(NICKNAME_DATA.map((item) => item.id), data.nicknames);
    const correctHundreds = Math.min(0xffffff, Math.floor((data.totals.correct || 0) / 100));
    const bytes = [
      1, stageIndex & 0xff, danIndex & 0xff,
      scrollMask & 0xff, (scrollMask >> 8) & 0xff,
      nicknameMask & 0xff, (nicknameMask >> 8) & 0xff, (nicknameMask >> 16) & 0xff,
      correctHundreds & 0xff, (correctHundreds >> 8) & 0xff, (correctHundreds >> 16) & 0xff,
      Math.min(255, data.streak.days || 0)
    ];
    bytes.push(crc8(bytes));
    return groupCode(encode5(bytes));
  }

  function restoreCode(code, name) {
    if (isTeacherMode()) throw new Error("先生モードをOFFにしてから、もどしてね");
    const compact = String(code || "").replace(/[\s-]/g, "");
    const bytes = decode5(compact);
    const parsed = parseCodePayload(bytes);
    const payload = parsed.payload;
    const scrollMask = payload[3] | (payload[4] << 8);
    const nicknameMask = payload[5] | (payload[6] << 8) | ((parsed.hasNicknameHigh ? payload[7] : 0) << 16);
    const correctOffset = parsed.hasNicknameHigh ? 8 : 7;
    const correctHundreds = payload[correctOffset] | (payload[correctOffset + 1] << 8) | (payload[correctOffset + 2] << 16);
    const streakDays = payload[correctOffset + 3];
    const restored = defaultSave(name || (load() && load().name) || "しのびまる", CURRICULUM_DATA.stages[payload[1]] ? CURRICULUM_DATA.stages[payload[1]].id : "nyumon1");
    restored.v = payload[0] || 1;
    restored.dan = DAN_ORDER[payload[2]] || "none";
    restored.scrolls = idsFromMask(JUTSU_DATA.map((item) => item.id), scrollMask);
    restored.nicknames = idsFromMask(NICKNAME_DATA.map((item) => item.id), nicknameMask);
    restored.equippedNickname = restored.nicknames[0] || "";
    restored.totals.correct = correctHundreds * 100;
    restored.totals.keys = restored.totals.correct;
    restored.streak = { last: todayJst(), days: streakDays };
    return save(restored, { restore: true });
  }

  function parseCodePayload(bytes) {
    if (bytes.length >= 13) {
      const payload = bytes.slice(0, 12);
      if (crc8(payload) === bytes[12]) return { payload, hasNicknameHigh: true };
    }
    if (bytes.length >= 12) {
      const payload = bytes.slice(0, 11);
      if (crc8(payload) === bytes[11]) return { payload, hasNicknameHigh: false };
    }
    throw new Error("あいことばが ちがうみたい");
  }

  function maskFromIds(order, ids) {
    return order.reduce((mask, id, index) => ids.includes(id) ? mask | (1 << index) : mask, 0);
  }

  function idsFromMask(order, mask) {
    return order.filter((_, index) => (mask & (1 << index)) !== 0);
  }

  function crc8(bytes) {
    let crc = 0;
    for (const byte of bytes) {
      crc ^= byte;
      for (let i = 0; i < 8; i += 1) crc = (crc & 0x80) ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
    return crc;
  }

  function encode5(bytes) {
    let bits = "";
    bytes.forEach((byte) => { bits += byte.toString(2).padStart(8, "0"); });
    while (bits.length % 5) bits += "0";
    let output = "";
    for (let i = 0; i < bits.length; i += 5) output += CODE_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
    return output;
  }

  function decode5(text) {
    let bits = "";
    for (const char of text) {
      const index = CODE_ALPHABET.indexOf(char);
      if (index < 0) throw new Error("あいことばが ちがうみたい");
      bits += index.toString(2).padStart(5, "0");
    }
    const bytes = [];
    for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
    return bytes;
  }

  function groupCode(code) {
    return code.match(/.{1,5}/g).join("-");
  }

  function setSyncAdapter(adapter) {
    syncAdapter = adapter || null;
  }

  function exportBackup() {
    return JSON.stringify({ format: "ninda-do-backup", version: 1, exportedAt: now(), save: ensure() }, null, 2);
  }

  function parseBackup(text) {
    if (typeof text !== "string" || text.length > 2 * 1024 * 1024) throw new Error("バックアップの大きさがちがいます");
    const backup = JSON.parse(text);
    if (backup.format !== "ninda-do-backup" || backup.version !== 1 || !backup.save) throw new Error("忍打道のバックアップをえらんでね");
    const data = backup.save;
    if (data.v !== 1 || typeof data.name !== "string" || !CURRICULUM_DATA.stages.some((stage) => stage.id === data.currentStage)
      || !DAN_ORDER.includes(data.dan) || !data.totals || ["keys", "correct", "miss", "words"].some((key) => !Number.isSafeInteger(data.totals[key]) || data.totals[key] < 0)
      || data.totals.keys !== data.totals.correct + data.totals.miss
      || ["clearedStages", "scrolls", "nicknames", "eventLog"].some((key) => !Array.isArray(data[key]))) throw new Error("バックアップの記録がこわれています");
    const references = { clearedStages: CURRICULUM_DATA.stages.map((item) => item.id), scrolls: JUTSU_DATA.map((item) => item.id), nicknames: NICKNAME_DATA.map((item) => item.id) };
    if (Object.entries(references).some(([field, ids]) => data[field].some((id) => !ids.includes(id)) || new Set(data[field]).size !== data[field].length)
      || data.name !== sanitizeName(data.name) || !data.keyStats || typeof data.keyStats !== "object" || Array.isArray(data.keyStats)
      || Object.entries(data.keyStats).some(([key, stat]) => !FINGER_DATA.keys[key] || !stat || ["attempts", "misses", "sumLatency"].some((field) => !Number.isFinite(stat[field]) || stat[field] < 0) || stat.misses > stat.attempts)
      || data.eventLog.some((entry) => !entry || !Number.isFinite(entry.ts) || typeof entry.type !== "string")) throw new Error("バックアップの記録がこわれています");
    const normalized = normalize(data);
    if (data.learning && data.learning.lessonPack) LearningManager.parseLesson(data.learning.lessonPack);
    normalized.settings.teacherMode = false;
    return normalized;
  }

  function restoreBackup(text) {
    if (isTeacherMode()) throw new Error("先生モードをOFFにしてから、もどしてね");
    const restored = parseBackup(text);
    return save(restored, { restore: true });
  }

  function stageUnlocked(stageId, saveData) {
    const data = saveData || ensure();
    const stages = CURRICULUM_DATA.stages;
    const stage = stages.find((item) => item.id === stageId);
    return !!stage && (isTeacherMode(data) || stage.type === "nyumon" || data.clearedStages.includes(stageId)
      || stages.findIndex((item) => item.id === stageId) <= stages.findIndex((item) => item.id === data.unlockedStage));
  }

  function updateCourierBest(courseId, score, words) {
    const before = ensure().best.courier[courseId];
    if (!GAME_DATA.courses.some((course) => course.id === courseId) || !Number.isInteger(score) || score < 0
      || !Number.isInteger(words) || words < 0 || isTeacherMode() || before && score <= before.score) return { updated: false, best: before || null };
    const saved = update((data) => { data.best.courier[courseId] = { score, words, date: todayJst() }; });
    return { updated: true, best: saved.best.courier[courseId] };
  }

  function isCourierCourse(id) {
    return GAME_DATA.courses.some((course) => course.id === id);
  }

  function isDeliveryBest(delivered) {
    return Number.isSafeInteger(delivered) && delivered > 0;
  }

  function updateLanternBest(id, delivered) {
    if (!isCourierCourse(id)) return { previous: 0, best: 0, updated: false };
    const current = load();
    const previous = current ? current.best.lanternCourier[id] || 0 : 0;
    if (!isDeliveryBest(delivered) || delivered <= previous || (current && isTeacherMode(current))) {
      return { previous, best: previous, updated: false };
    }
    const data = current || ensure();
    data.best.lanternCourier[id] = delivered;
    const best = save(data).best.lanternCourier[id] || 0;
    return { previous, best, updated: best > previous };
  }

  function saveCourierReplay(courseId, replay) {
    const course = GAME_DATA.courses.find((item) => item.id === courseId);
    if (!course || !NinjaGameManager.validReplay(replay, course)) return false;
    if (isTeacherMode()) return false;
    update((data) => { data.game.replays[courseId] = JSON.parse(JSON.stringify(replay)); });
    return true;
  }

  function equipOutfit(id) {
    return update((data) => {
      const item = GAME_DATA.outfits.find((entry) => entry.id === id);
      if (item && data.game.owned.includes(id)) data.game.equipped[item.slot] = id;
    });
  }

  return {
    STORAGE_KEY,
    DAN_ORDER,
    load,
    save,
    ensure,
    create,
    update,
    isTeacherMode,
    logEvent,
    markPracticed,
    addSessionSummary,
    grantStageClear,
    grantDan,
    updateBanzukeBest,
    mergeKeyStats,
    updateStreak,
    betterRhythm,
    nextStageId,
    sanitizeName,
    setSetting, battlePace,
    setEquippedNickname,
    selectGardenPlant,
    grantNickname,
    exportCode,
    restoreCode,
    reset,
    setSyncAdapter,
    flush, exportBackup, parseBackup, restoreBackup, stageUnlocked, updateCourierBest, updateLanternBest, saveCourierReplay, equipOutfit, day: todayJst,
    brokenNumbers, brokenText,
    hasBrokenSave: () => damaged !== null,
    storageStatus: () => ({ persistent: !memoryOnly, warning: storageWarning })
  };
})();
