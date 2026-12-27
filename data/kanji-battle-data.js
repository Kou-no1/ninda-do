// 漢字の読みバトル「漢字の陣」の設定: 敵・けいこ・ダメージ定数・文言。
// 数値は試算(想定の打鍵速さ・考える時間)で決めた初期値。公開前に子どもの実測で調整すること。
const KANJI_BATTLE_DATA = globalThis.KANJI_BATTLE_DATA = {
  id: "kanji-jin",
  label: "漢字の陣",
  stageId: "battle",        // 昇段試験の判定(stageId "jissen")に影響させないための専用ID
  unlockDan: "genin",       // 攻撃ゲージあり「実戦バトル」の解放段。けいこは最初から遊べる。
  player: { life: 5 },
  battle: { limitSeconds: 180, questionsPerPick: 40, weakRatio: 1 / 3 },
  paced(enemy, pace) {
    if (!enemy || pace !== "slow") return {enemy, config:this, slow:false};
    const {baseMs,perKeyMs} = enemy.attack;
    return {
      enemy:{...enemy, attack:{baseMs:baseMs*1.8, perKeyMs:perKeyMs*1.8, power:1}},
      config:{...this, battle:{...this.battle, limitSeconds:300}}, slow:true
    };
  },
  keiko: { questions: 20, enemyId: "keiko-ningyo", grades: [10, 9, 8, 7, 6, 5, 4, 3, 2.5, 2, 1.5, 1] },
  // 1語を打ち切った時にまとめて与えるダメージ:
  //   total = round((perUnit×かな数 + (finishBase + finishPerUnit×かな数) × 速さ倍率 × 連撃倍率) × ヒント倍率)
  //   速さ倍率 = 1 + fastBonus × (敵ゲージののこり割合 0〜1)  連撃倍率 = 1 + min(comboMax, comboStep × 直前までの連撃数)
  damage: { perUnit: 1, finishBase: 8, finishPerUnit: 2, fastBonus: 0.5, comboStep: 0.1, comboMax: 0.5, hintRate: 0.5 },
  // ミスでは敵の攻撃ゲージが少し進む(被弾はしない)。「ん」まわりのミスは進めない。
  missGauge: 0.06,
  rescue: { missesOnSameUnit: 2, showMs: 3000 },
  nHold: { noticeAfterMs: 1500 },   // 最後の「ん」を1回だけ打って止まっているとき、ゲージを止めて案内を出すまでの時間
  combo: { tierAt: [3, 6, 10], shurikenEvery: 3, shurikenMax: 5 },
  // 語の復習の記録(苦手な語だけを保存する)。段が clearStage に届いたら「おぼえた」として記録から消す。
  srs: { intervals: [0, 1, 2, 4, 7, 15, 30], clearStage: 3, weakMax: 200 },
  score: { defeatBonus: true, lifeBonus: 50 },
  gradeLabel(grade) { return (Number.isInteger(grade) ? grade : "準"+Math.floor(grade))+"級"; },
  // The menu, preview and direct start share the same gate. Old book IDs stay valid.
  special: {id:"niji-hoo", artId:"niji-hoo", name:"虹の鳳凰（ほうおう）", rank:"秘伝", hp:360,
    grades:[10,9,8,7,6,5,4,3,2.5,2,1.5,1], attack:{baseMs:12500, perKeyMs:1100, power:1}, score:1800},
  opponents() { return [...this.enemies, this.special]; },
  honors(battle) {
    const cleared = this.enemies.filter(e => battle?.book?.includes(e.id));
    const rainbow = cleared.filter(e => battle.wins?.[e.id]?.count >= 10).length;
    return {outfit:cleared.length === this.enemies.length, rainbow, secret:rainbow === this.enemies.length};
  },
  readingTitle(battle) {
    const n = battle?.readIds?.length || 0;
    const levels = [[10,"読みはじめ"],[50,"読み見習い"],[100,"百語読み"],[300,"三百語読み"],
      [500,"五百語読み"],[1000,"千語読み"],[2000,"二千語読み"],[3000,"三千語読み"]];
    const title = levels.filter(([count]) => count <= n).pop()?.[1] || "";
    const next = levels.find(([count]) => count > n);
    if (!next && this.mastered(battle)) return {title:"漢字神", label:"漢字神　全語制覇！"};
    const [count, name] = next || [KanjiBattleWords.poolForGrades().length, "漢字神"];
    return {title, label:(title || "自力で "+n+"語")+"　あと"+(count-n)+"語で「"+name+"」"};
  },
  mastered(battle) {
    const grades = globalThis.KANJI_YOMI?.grades;
    if (!grades || !battle?.readIds?.length) return false;
    const read = new Set(battle.readIds);
    return this.keiko.grades.every(g => grades[g]?.length && grades[g].every(([id]) => read.has(id)));
  },
  enemyGate(enemy, save) {
    const index = this.enemies.indexOf(enemy);
    const ranked = RANK_DATA.dans.some(r => r.id === save.dan);
    if (enemy === this.special) {
      const {secret,rainbow} = this.honors(save.battle);
      return {index:this.enemies.length, unlocked:!!save.settings?.teacherMode || (ranked && secret),
        label:"虹印 "+rainbow+" / 8（各10勝）"};
    }
    const book = save.battle?.book || [];
    // Old saves may contain out-of-order victories. Keep them and reveal only the continuous path.
    const first = this.enemies.findIndex(e => !book.includes(e.id));
    const cleared = first < 0 ? this.enemies.length : first;
    const unlocked = index >= 0 && (!!save.settings?.teacherMode || (ranked && index <= cleared));
    const prior = this.enemies[index-1];
    const label = !prior ? "下忍" : ranked && index === cleared+1
      ? prior.name.split("（")[0]+"を撃破" : "第"+index+"戦をクリア";
    return {unlocked,label,index,cleared};
  },
  // attack: 1問ごとの攻撃間隔(ms) = baseMs + perKeyMs × 打つキーの数。power は被弾で減るライフ。
  enemies: [
    { id: "sumi-kozo", name: "すみこぞう", artId: "sumi-kozo", rank: "下忍", hp: 60, grades: [10, 9],
      attack: { baseMs: 7000, perKeyMs: 900, power: 1 }, score: 100, bookName: "すみこぞう" },
    { id: "kami-fubuki", name: "かみふぶき", artId: "kamifubuki", rank: "下忍", hp: 100, grades: [8, 7],
      attack: { baseMs: 6000, perKeyMs: 750, power: 1 }, score: 200, bookName: "かみふぶき" },
    { id: "karakuri-fude", name: "からくり筆", artId: "karakuri-fude", rank: "下忍", hp: 140, grades: [6],
      attack: { baseMs: 5500, perKeyMs: 700, power: 1 }, score: 300, bookName: "からくり筆" },
    { id: "oo-suzuri", name: "大すずり", artId: "oo-suzuri", rank: "下忍", hp: 180, grades: [5],
      attack: { baseMs: 5500, perKeyMs: 600, power: 2 }, score: 500, bookName: "大すずり" },
    { id:"kuro-byobu", name:"黒屏風（くろびょうぶ）", artId:"kuro-byobu", rank:"中忍",
      hp:210, grades:[4,3], attack:{baseMs:8200,perKeyMs:800,power:1}, score:650 },
    { id:"yoto-kagura", name:"妖刀かぐら", artId:"yoto-kagura", rank:"上忍",
      hp:240, grades:[2.5,2], attack:{baseMs:9000,perKeyMs:850,power:1}, score:800 },
    { id:"shikkoku-tengu", name:"漆黒天狗", artId:"shikkoku-tengu", rank:"達人",
      hp:270, grades:[1.5], attack:{baseMs:11000,perKeyMs:950,power:1}, score:1000 },
    { id:"kanji-daimaou", name:"墨龍（ぼくりゅう）", artId:"kanji-daimaou", rank:"皆伝",
      hp:300, grades:[1], attack:{baseMs:12500,perKeyMs:1000,power:1}, score:1300 }
  ],
  // けいこの相手(的)。HPは「語の数」。1語うつごとに1へる。攻撃はしない。
  keikoTarget: { id: "keiko-ningyo", name: "けいこ人形", artId: "keiko-dummy" },
  text: {
    stageName: "漢字の陣",
    keikoName: "けいこ",
    desc: "漢字の読みをうって、てきをたおす。",
    keikoDesc: "ゲージも時間もなし。ヒントを見ながら、ゆっくり読みをうつ。",
    battleLocked: "下忍に昇段するとひらく",
    hint: "ヒント",
    nNotice: "「ん」は n を2回",
    won: "てきをたおした！",
    lost: "やられた…",
    lostTime: "時間切れ",
    keikoDone: "けいこ、おつかれさま！",
    unread: "まだ読めなかった漢字",
    unreadNone: "ぜんぶ読めたよ。",
    unreadNote: "次の「漢字の陣」で、ねらってでるよ。",
    credit: "漢字の読みは JMdict / KANJIDIC2（© EDRDG, CC BY-SA 4.0）をもとにしています。",
    teacherNote: "先生モードのため、記録はのこりません",
    growth: "漢字の陣"
  }
};
