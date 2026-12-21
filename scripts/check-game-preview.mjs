import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = vm.createContext({});
for (const table of ["curriculum", "rank", "game", "kanji-battle", "game-preview"]) {
  vm.runInContext(fs.readFileSync(new URL("../data/" + table + "-data.js", import.meta.url), "utf8"), context);
}
for (const file of ["data/romaji-data.js", "js/input-engine.js"]) {
  vm.runInContext(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"), context);
}
const data = vm.runInContext("GamePreviewData", context);
const save = Object.freeze({ currentStage: "nyumon1", unlockedStage: "kyu3", dan: "none", settings: Object.freeze({}) });
const ids = data.ids();
assert.equal(new Set(ids).size, 20);
for (const id of ids) {
  const { scene, target } = data.game(id);
  assert.equal(data.scenes[scene].length, 7);
  const [, kana, keys] = data.scenes[scene];
  const engine = context.InputEngine.start(kana);
  for (const key of keys) assert.notEqual(engine.handleKey(key), "miss", id);
  assert.ok(engine.isDone(), id);
  let last = 0;
  for (const stage of context.CURRICULUM_DATA.stages) {
    const p = data.progress(id, { ...save, unlockedStage: stage.id });
    assert.ok(!p.unlocked && p.progressRatio >= last && p.progressRatio < 1);
    if (stage.id === "nyumon1") assert.equal(p.progressRatio, 0);
    last = p.progressRatio;
  }
  const ranks = context.RANK_DATA.dans.map(r => r.id);
  for (const dan of ranks) {
    const p = data.progress(id, { ...save, dan });
    assert.equal(p.unlocked, ranks.indexOf(dan) >= ranks.indexOf(target));
    assert.ok(p.progressRatio >= last && p.progressRatio <= 1);
    assert.equal(p.progressRatio === 1, p.unlocked);
    last = p.progressRatio;
  }
  const demo = data.progress(id, { ...save, settings: { teacherMode: true } });
  assert.ok(demo.unlocked && demo.progressText.includes("記録なし"));
}
assert.match(data.progress("kanji-jin", save).progressText, /あと3つで 下忍/);
assert.equal(data.progress("kanji-jin", save).nextAction.practice, "keiko");
assert.equal(data.progress("shippu", save).nextAction.stageId, "kyu3");
assert.equal(data.progress("yama-bin", { ...save, dan: "genin", practicedDans: ["genin"] }).nextAction.card, "dan-exam");
assert.equal(data.progress("lamp-tsuki-bin", { ...save, dan: "chunin" }).unlocked, false);
assert.equal(data.progress("lamp-tsuki-bin", { ...save, dan: "jonin" }).unlocked, true);
for (const enemy of context.KANJI_BATTLE_DATA.enemies) assert.equal(data.game(enemy.id).target, enemy.unlockDan || "genin");
const enemies=context.KANJI_BATTLE_DATA.enemies;
for (let n=0;n<=enemies.length;n++) {
  const pupil={...save,dan:"jonin",battle:{book:enemies.slice(0,n).map(e=>e.id)}};
  for(const [i,e] of enemies.entries()){
    const p=data.progress(e.id,pupil);
    assert.equal(p.unlocked,i<=n);
    if(i>n) assert.ok(!p.displayName.includes(e.name));
  }
}
assert.doesNotMatch(JSON.stringify(data.progress("michi-kage", save)), /影/);
assert.match(data.progress("michi-tokujonin", { ...save, dan: "jonin" }).displayName, /特上忍/);
assert.match(data.progress("michi-kage", { ...save, dan: "tokujonin" }).displayName, /影/);
console.log("OK preview: 20 cards across 14 stages and 5 ranks, teacher, practice, frontier and 8 enemies");
