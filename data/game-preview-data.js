// 見本専用。解放条件は実戦と共通の表から読み、成績や出題プールには触れない。
const GamePreviewData = (() => {
  const scenes = {
    "kanji-jin": ["手裏剣", "しゅりけん", "shurikenn", "よむ", "うつ", "たおす！", "−10　てきを たおした！"],
    courier: ["ひかり", "ひかり", "hikari", "にもつ", "はこぶ", "とどける", "巻物が とどいた！"],
    lantern: ["ひかり", "ひかり", "hikari", "よむ", "ミスなし", "ともす", "２本とどけて 灯がふえた！"],
    shippu: ["忍者", "にんじゃ", "ninnja", "よむ", "つなぐ", "つかむ", "手裏剣の しるしをゲット！"],
    "word-jissen": ["かぜ", "かぜ", "kaze", "みる", "うつ", "つぎへ", "つぎのことば　あめ"],
    "sentence-jissen": ["月が出た", "つきがでた", "tukigadeta", "よむ", "つなぐ", "おわり", "一文 うてた！"],
    "meibun-jissen": ["雨ニモマケズ", "あめにもまけず", "amenimomakezu", "よむ", "うつ", "つづき", "つぎの一節へ"],
    "koten-jissen": ["春はあけぼの", "はるはあけぼの", "haruhaakebono", "よむ", "うつ", "味わう", "古文を よみきった！"],
    literature: ["古池や", "ふるいけや", "huruikeya", "えらぶ", "うつ", "つづき", "蛙飛びこむ　水の音"],
    weak: ["きつね", "きつね", "kitune", "にがて", "れんしゅう", "できた", "にがてなキーも うてた！"]
  };
  function game(id) {
    const menu = RANK_DATA.jissenMenu.find(m => m.id === id);
    if (menu) return { id, name: menu.label, target: menu.unlockDan, scene: id };
    const course = GAME_DATA.courses.find(c => c.id === id || id === "lamp-" + c.id);
    if (course) {
      const lamp = id !== course.id;
      return { id, name: course.label + (lamp ? "・灯つなぎ便" : ""), target: course.dan, scene: lamp ? "lantern" : "courier" };
    }
    const road = RANK_DATA.banzuke.courses.find(c => c.id === id);
    if (road) return { id, name: road.label, target: road.dan, scene: "shippu" };
    const enemy = KANJI_BATTLE_DATA.enemies.find(e => e.id === id);
    if (enemy) return { id, name: enemy.name, enemy, target: KANJI_BATTLE_DATA.unlockDan, scene: "kanji-jin" };
    return null;
  }
  function ids() {
    const featured = ["kanji-jin", "courier", "shippu"];
    return [...featured, ...RANK_DATA.jissenMenu.map(m => m.id).filter(id => !featured.includes(id)),
      ...GAME_DATA.courses.flatMap(c => [c.id, "lamp-" + c.id]),
      ...RANK_DATA.banzuke.courses.map(c => c.id)];
  }
  function progress(id, save) {
    const { target, scene, name: title, enemy } = game(id);
    const ranks = RANK_DATA.dans, stages = CURRICULUM_DATA.stages;
    const goal = ranks.findIndex(r => r.id === target);
    const dan = ranks.findIndex(r => r.id === save.dan);
    const teacher = !!save.settings?.teacherMode;
    const gate = enemy && KANJI_BATTLE_DATA.enemyGate(enemy,save);
    const unlocked = gate ? gate.unlocked : teacher || dan >= goal;
    const index = key => stages.findIndex(s => s.id === key);
    const step = Math.max(0, index(save.unlockedStage), index(save.currentStage));
    const now = dan < 0 ? stages[step].label : ranks[dan].label;
    const total = stages.length + goal;
    const done = dan < 0 ? step : stages.length + dan;
    // The village reveals a secret rank only at its immediate predecessor.
    const secret = ranks[goal].secret && !teacher && dan < goal - 1;
    const name = secret ? "？？？" : ranks[goal].label;
    const displayName = secret ? "？？？の道（" + (goal + 1) + "）" : title;
    const nextAction = dan < 0
      ? { screen: "stage", stageId: stages[step].id }
      : { screen: "jissen", card: save.practicedDans?.includes(save.dan) && dan + 1 < ranks.length ? "dan-exam" : "word-jissen" };
    if (scene === "kanji-jin") nextAction.practice = "keiko";
    if (gate && !unlocked) {
      if (dan >= 0) nextAction.screen = "opponents";
      return {unlocked,displayName:"第"+(gate.index+1)+"戦　？？？",unlockLabel:gate.label+"で かいほう",nextAction,
        progressText:dan < 0 ? "実戦は下忍から" : "あと"+(gate.index-gate.cleared)+"体",
        progressRatio:gate.index ? gate.cleared/gate.index : 0};
    }
    return { unlocked, displayName, unlockLabel: name + "で かいほう",
      progressText: teacher ? "先生モード・記録なし" : unlocked ? "いま：" + now + "　あそべるよ！" :
        "いま：" + now + "　あと" + (total - done) + "つで " + name + "！",
      progressRatio: unlocked ? 1 : done / total, nextAction };
  }
  return { game, ids, progress, scenes };
})();
