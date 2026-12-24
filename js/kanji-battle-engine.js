// 漢字の読みバトルの計算と状態の移りかわり。DOM・タイマー・乱数・保存にはさわらない(純粋)。
// 時間は tick(battle, 経過ms) で外から進める。呼び出し側(KanjiBattleManager)が実時間をはかって渡す。
//
// 流れ: createBattle → startQuestion → onKey(キーごと) / tick(時間) / setHint → completeQuestion(1語うちきり)
//        → (敵のHPが0なら phase "waveClear")  → settle(battle, "won") ほか。
// 各関数はビューに見せる出来事(events)を配列で返す。ビューが受けとる形(type, damage, combo ...)に合わせてある。
const KanjiBattleEngine = globalThis.KanjiBattleEngine = (function () {
  "use strict";

  const clamp01 = (value) => Math.min(1, Math.max(0, value));

  function cfg(battle) {
    return battle && battle.config || KANJI_BATTLE_DATA;
  }

  // 1問ごとの敵の攻撃間隔(ms) = baseMs + perKeyMs × 打つキーの数
  function attackIntervalMs(enemy, keys) {
    const attack = enemy && enemy.attack;
    if (!attack) return 0;
    return Math.round(attack.baseMs + attack.perKeyMs * Math.max(0, keys || 0));
  }

  // 1語うちきったときのダメージ。1打ごとには減らさず、まとめて与える。
  //   gaugeRemaining: 敵の攻撃ゲージののこり割合(0〜1)。早く打つほど大きい。
  //   combo: この語の前までの連撃数。 hintUsed: ヒントを開いた語は半減。
  function damageFor(input, damage) {
    const d = damage || KANJI_BATTLE_DATA.damage;
    const units = Math.max(0, input.units || 0);
    const speed = 1 + d.fastBonus * clamp01(input.gaugeRemaining === undefined ? 1 : input.gaugeRemaining);
    const chain = 1 + Math.min(d.comboMax, d.comboStep * Math.max(0, input.combo || 0));
    const finish = (d.finishBase + d.finishPerUnit * units) * speed * chain;
    const total = (d.perUnit * units + finish) * (input.hintUsed ? d.hintRate : 1);
    return Math.max(1, Math.round(total));
  }

  function comboTier(combo, config) {
    const fx = (config || KANJI_BATTLE_DATA).combo;
    return fx.tierAt.filter((step) => combo >= step).length;
  }

  function shurikenCount(combo, config) {
    const fx = (config || KANJI_BATTLE_DATA).combo;
    return Math.min(fx.shurikenMax, Math.floor(Math.max(0, combo) / fx.shurikenEvery));
  }

  function createBattle(options) {
    const config = options.config || KANJI_BATTLE_DATA;
    const mode = options.mode === "keiko" ? "keiko" : "battle";
    let enemy;
    if (mode === "keiko") {
      const target = config.keikoTarget;
      enemy = { id: target.id, name: target.name, artId: target.artId, maxHp: options.questions || config.keiko.questions, hp: options.questions || config.keiko.questions, attack: null };
    } else {
      const source = options.enemy || (config.opponents?.() || config.enemies).find((item) => item.id === options.enemyId);
      if (!source) throw new Error("KanjiBattleEngine: 敵が見つかりません " + options.enemyId);
      enemy = { id: source.id, name: source.name, artId: source.artId, maxHp: source.hp, hp: source.hp, attack: Object.assign({}, source.attack), score: source.score || 0 };
    }
    return {
      config, mode, enemy,
      life: config.player.life, maxLife: config.player.life,
      score: 0, combo: 0, maxCombo: 0,
      phase: "ready", paused: false, started: false,
      outcome: "", reason: "",
      question: null, results: [],
      words: 0, damageTotal: 0, elapsedMs: 0, attackCount: 0
    };
  }

  function startQuestion(battle, item, options) {
    if (battle.outcome || battle.phase === "waveClear") return [];
    const events = [];
    const attackEnabled = battle.mode === "battle";
    const reading = item.reading || item.text;
    const keys = Number.isFinite(item.keys) ? item.keys : InputEngine.preferredRomaji(reading).length;
    const units = Array.isArray(item.kanaUnits) ? item.kanaUnits : InputEngine.segment(reading).map((unit) => unit.kana);
    battle.question = {
      id: item.id, word: item.word, reading,
      units: units.slice(),
      keys,
      attackEnabled,
      intervalMs: attackEnabled ? attackIntervalMs(battle.enemy, keys) : 0,
      elapsedMs: 0, attacked: false, revealed: false, hintOpen: false, hintUsed: false, assisted: false,
      misses: 0, missUnit: -1, missRun: 0, rescueMs: 0,
      holdN: false, holdMs: 0, notice: "", noticeMs: 0
    };
    battle.phase = "typing";
    if (!battle.started) {
      battle.started = true;
      events.push({ type: "waveStart", enemyId: battle.enemy.id, questionId: item.id });
    }
    return events;
  }

  function onKey(battle, event) {
    const q = battle.question;
    if (!q || battle.phase !== "typing" || battle.outcome || battle.paused) return [];
    const events = [];
    const base = { enemyId: battle.enemy.id, questionId: q.id };
    if (event.correct) {
      q.missUnit = -1;
      q.missRun = 0;
      q.rescueMs = 0;
      // 最後の「ん」を n 1回だけうって止まっているとき、ゲージを止める(tick が案内を出す)
      q.holdN = event.kana === "ん" && event.key === "n" && event.unitIndex === q.units.length - 1 && !event.wordDone;
      if (!q.holdN) { q.holdMs = 0; if (q.notice) { q.notice = ""; q.noticeMs = 0; } }
      events.push(Object.assign({ type: "keyHit", unitIndex: event.unitIndex }, base));
      return events;
    }
    q.misses += 1;
    if (event.unitIndex === q.missUnit) q.missRun += 1;
    else { q.missUnit = event.unitIndex; q.missRun = 1; }
    if (q.missRun >= battle.config.rescue.missesOnSameUnit) {
      q.rescueMs = battle.config.rescue.showMs;
      if (q.rescueMs > 0 && !q.hintOpen && !q.revealed && event.kana !== "ん") q.assisted = true;
    }
    // 「ん」の打ちかたのミスは、ゲージを進めず、短い案内を出す(読めているのに打ちかたでやられないように)。
    if (event.kana === "ん") {
      q.notice = battle.config.text.nNotice;
      q.noticeMs = 3000;
    } else if (q.attackEnabled && !q.attacked) {
      q.elapsedMs += battle.config.missGauge * q.intervalMs;
    }
    events.push(Object.assign({ type: "miss", missCount: q.misses, unitIndex: event.unitIndex }, base));
    return events.concat(checkAttack(battle));
  }

  function checkAttack(battle) {
    const q = battle.question;
    if (!q || !q.attackEnabled || q.attacked || battle.outcome || q.elapsedMs < q.intervalMs) return [];
    q.attacked = true;
    q.elapsedMs = q.intervalMs;
    q.revealed = true;       // 被弾したら読みを自動で見せる。この問題では、もう攻撃しない。
    q.hintOpen = true;
    q.hintUsed = true;
    battle.attackCount += 1;
    battle.life = Math.max(0, battle.life - (battle.enemy.attack.power || 1));
    battle.combo = 0;
    const events = [{ type: "playerHit", enemyId: battle.enemy.id, questionId: q.id, attackId: `${q.id}#${battle.attackCount}` }];
    if (battle.life <= 0) finish(battle, "lost", "life");
    return events;
  }

  // 時間を dtMs すすめる。paused のあいだ・語のあいだは何もしない。
  function tick(battle, dtMs) {
    const q = battle.question;
    if (!q || battle.phase !== "typing" || battle.outcome || battle.paused || !(dtMs > 0)) return [];
    battle.elapsedMs += dtMs;
    q.rescueMs = Math.max(0, q.rescueMs - dtMs);
    if (q.noticeMs > 0) {
      q.noticeMs -= dtMs;
      if (q.noticeMs <= 0) { q.notice = ""; q.noticeMs = 0; }
    }
    if (q.holdN) {
      q.holdMs += dtMs;
      if (q.holdMs >= battle.config.nHold.noticeAfterMs) { q.notice = battle.config.text.nNotice; q.noticeMs = 600; }
      return [];
    }
    if (!q.attackEnabled || q.attacked) return [];
    q.elapsedMs += dtMs;
    return checkAttack(battle);
  }

  function setHint(battle, open) {
    const q = battle.question;
    if (!q || battle.phase !== "typing" || q.revealed) return false;
    q.hintOpen = !!open;
    if (open) q.hintUsed = true;
    return q.hintOpen;
  }

  function setPaused(battle, paused) {
    battle.paused = !!paused;
  }

  // 1語を打ちきった。ダメージをまとめて与える。
  function completeQuestion(battle) {
    const q = battle.question;
    if (!q || battle.phase !== "typing" || battle.outcome) return { events: [], damage: 0, defeated: false, read: false };
    const events = [];
    const read = !q.hintUsed && !q.attacked && !q.assisted;
    const enemy = battle.enemy;
    const gaugeRemaining = q.attackEnabled ? (q.attacked ? 0 : clamp01(1 - q.elapsedMs / q.intervalMs)) : 1;
    const damage = battle.mode === "keiko" ? 1
      : damageFor({ units: q.units.length, gaugeRemaining, combo: battle.combo, hintUsed: q.hintUsed }, battle.config.damage);
    enemy.hp = Math.max(0, enemy.hp - damage);
    const defeated = enemy.hp <= 0;
    battle.score += damage;
    battle.damageTotal += damage;
    battle.words += 1;
    battle.results.push({ id: q.id, word: q.word, reading: q.reading, read, damage, assisted:q.assisted, hintUsed: q.hintUsed, attacked: q.attacked, misses: q.misses });
    events.push({ type: "wordHit", enemyId: enemy.id, questionId: q.id, damage, defeated });
    // 連撃: 一度もミス・被弾なしで読めた語がつづくほど増える。ヒントだけの語は、そのまま(増やさず、切らない)。
    if (q.attacked || q.misses > 0) battle.combo = 0;
    else if (!q.hintUsed) {
      battle.combo += 1;
      battle.maxCombo = Math.max(battle.maxCombo, battle.combo);
      events.push({ type: "comboStep", enemyId: enemy.id, questionId: q.id, combo: battle.combo, shurikenCount: shurikenCount(battle.combo, battle.config) });
    }
    if (defeated) {
      battle.phase = "waveClear";
      if (battle.mode === "battle") {
        if (battle.config.score.defeatBonus) battle.score += enemy.score || 0;
        battle.score += battle.life * battle.config.score.lifeBonus;
      }
    } else {
      battle.phase = "wordGap";
    }
    return { events, damage, defeated, read };
  }

  // 終わりにする。won は敵をたおしたあと、lost は ライフ0・時間切れ、aborted は途中でやめたとき。
  function finish(battle, outcome, reason) {
    if (battle.outcome) return battle;
    // Give the unfinished last word back for review without counting a hit or a miss.
    if (outcome === "lost" && battle.phase === "typing" && battle.question) {
      const {word,reading} = battle.question;
      battle.unfinished = {word,reading};
    }
    battle.outcome = outcome;
    battle.reason = reason || "";
    battle.phase = outcome;
    return battle;
  }

  function settle(battle) {
    if (battle.phase === "waveClear") finish(battle, "won", "defeated");
    return battle;
  }

  function viewState(battle) {
    if (battle.outcome) return battle.outcome;
    if (battle.paused) return "paused";
    return battle.phase;
  }

  function summary(battle) {
    return {
      mode: battle.mode, enemyId: battle.enemy.id, enemyName: battle.enemy.name,
      outcome: battle.outcome, reason: battle.reason,
      words: battle.words, damageTotal: battle.damageTotal, score: battle.score,
      maxCombo: battle.maxCombo, lifeLeft: battle.life, maxLife: battle.maxLife,
      unfinished: battle.unfinished || null,
      results: battle.results.slice(),
      unread: battle.results.filter((entry) => !entry.read)
    };
  }

  function clockOf(battle) {
    const q = battle.question;
    const active = !!q && q.attackEnabled && !q.attacked && battle.phase === "typing" && !battle.outcome;
    const interval = q ? q.intervalMs : 0;
    const remaining = q && q.attackEnabled ? Math.max(0, Math.round(interval - q.elapsedMs)) : 0;
    return {
      attackRemainingMs: active ? remaining : 0,
      attackIntervalMs: interval,
      attackWarning: active && interval > 0 && remaining / interval <= 0.3,
      hidden: battle.mode === "keiko"          // 実戦では、被弾後・語のあいだも時計(0秒)と自分のHPは出したまま。かくすのはけいこだけ
    };
  }

  // KanjiBattleView.render に渡す props を組みたてる。読みは、ヒントを開く・被弾するまでは伏せる。
  //   ctx: { runId, reducedMotion, teacherMode, session: {typed, rest, unitIndex, expectedKeys, isDone}, fingerSymbols, remainingSeconds }
  function buildViewProps(battle, ctx) {
    const q = battle.question;
    const session = ctx.session || { typed: "", rest: "", unitIndex: 0, expectedKeys: [], isDone: false };
    const text = battle.config.text;
    const visible = !!q && (q.hintOpen || q.revealed);
    const rescue = !!q && q.rescueMs > 0;
    const enemy = battle.enemy;
    return {
      runId: ctx.runId,
      mode: battle.mode,
      battleState: viewState(battle),
      reducedMotion: !!ctx.reducedMotion,
      teacherMode: !!ctx.teacherMode,
      hud: {
        stageName: text.stageName,
        enemyName: enemy.name,
        playerHp: battle.life, playerMaxHp: battle.maxLife,
        score: battle.score, combo: battle.combo,
        remainingSeconds: battle.mode === "battle" && Number.isFinite(ctx.remainingSeconds) ? ctx.remainingSeconds : null
      },
      enemy: { enemyId: enemy.id, enemyName: enemy.name, artId: enemy.artId, enemyHp: enemy.hp, enemyMaxHp: enemy.maxHp },
      clock: clockOf(battle),
      prompt: q ? {
        questionId: q.id, currentKanji: q.word,
        reading: visible ? q.reading : "",
        // 長さは常に語のかな数。読みが伏せられているあいだも、打ちおえた単位と、読みきった語は見せる(進みぐあいの表示用)。
        kanaUnits: q.units.map((kana, index) => (visible || session.isDone || index < session.unitIndex ? kana : "")),
        unitCount: q.units.length,
        unitIndex: session.unitIndex,
        typedRomaji: session.typed || "",
        remainingRomaji: visible ? session.rest || "" : "",
        isDone: !!session.isDone
      } : { questionId: "", currentKanji: "", reading: "", kanaUnits: [], unitCount: 0, unitIndex: 0, typedRomaji: "", remainingRomaji: "", isDone: false },
      hint: {
        hintOpen: !!q && q.hintOpen,
        canHint: !!q && battle.phase === "typing" && !q.revealed && !battle.outcome,
        notice: q ? q.notice : ""
      },
      guide: {
        guideLevel: visible ? 1 : 0,
        expectedKeys: (visible || rescue) && !session.isDone ? (session.expectedKeys || []).slice() : [],
        rescue,
        fingerSymbols: !!ctx.fingerSymbols
      },
      comboFx: { comboTier: comboTier(battle.combo, battle.config), shurikenCount: shurikenCount(battle.combo, battle.config) }
    };
  }

  return {
    attackIntervalMs, damageFor, comboTier, shurikenCount,
    createBattle, startQuestion, onKey, tick, setHint, setPaused, completeQuestion, finish, settle,
    viewState, summary, clockOf, buildViewProps
  };
})();
