import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scripts = [...fs.readFileSync(path.join(root, "index.html"), "utf8").matchAll(/<script src="([^"]+)"/g)].map((match) => match[1]);
const plain = (value) => JSON.parse(JSON.stringify(value));
let tests = 0;
function test(name, fn) { fn(); tests += 1; console.log(`OK ${name}`); }

function fixture(storageOptions = {}) {
  let time = Date.UTC(2026, 9, 3, 3);
  const values = new Map();
  class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [time])); } static now() { return time; } }
  const noop = () => {};
  const document = { addEventListener: noop, createElement: () => ({ remove: noop }), body: { appendChild: noop } };
  const context = vm.createContext({ console, TextEncoder, Date: FakeDate, document, performance: { now: () => time },
    localStorage: { getItem: (key) => values.get(key) || null, setItem: (key, value) => { if (storageOptions.quota) throw new Error("quota"); values.set(key, value); }, removeItem: (key) => values.delete(key) },
    setTimeout: noop, clearTimeout: noop, addEventListener: noop });
  context.window = context;
  context.globalThis = context;
  for (const file of scripts) vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
  context.NindaApp = undefined;
  return { context, values, advance: (ms) => { time += ms; } };
}

test("PWA release and fixed offline list match the application, manifest and installed icons", () => {
  const base = "https://example.invalid/class/ninda-do/";
  const ctx = vm.createContext({URL, self:{registration:{scope:base},addEventListener(){}}});
  vm.runInContext(fs.readFileSync(path.join(root, "sw.js"), "utf8"), ctx);
  const {assets, RELEASE} = vm.runInContext("({assets, RELEASE})", ctx);
  assert.equal(RELEASE, vm.runInContext("APP_VERSION", fixture().context));
  const manifest = JSON.parse(fs.readFileSync(path.join(root,"manifest.webmanifest"),"utf8"));
  const files = [...new Set([...scripts,"index.html","poster.html","style.css","dojo-design.css","kanji-battle.css","game-preview.css","reward-celebration.css","tomoshibi.css","manifest.webmanifest","favicon.svg",
  "assets/enemies/kamifubuki.webp", "assets/enemies/kanji-daimaou.webp", "assets/enemies/karakuri-fude.webp",
  "assets/enemies/keiko-dummy.webp", "assets/enemies/kuro-byobu.webp", "assets/enemies/oo-suzuri.webp",
  "assets/enemies/shikkoku-tengu.webp", "assets/enemies/sumi-kozo.webp", "assets/enemies/yoto-kagura.webp",
    "media/kanji-hero.webm", "media/kanji-hero.mp4", "media/kanji-hero-poster.webp", "icons/ninda-180.png",...manifest.icons.map(icon=>icon.src)])];
  assert.deepEqual(Array.from(assets).sort(), files.map(file=>new URL(file,base).href).sort());
  for (const file of files) assert.ok(fs.statSync(path.join(root,file)).size > 0, file);
});

test("KPM uses all elapsed time, not the last hit", () => {
  const f = fixture(); const metrics = f.context.MetricsEngine.createSession({ mode: "jissen" });
  f.advance(1000);
  for (let i = 0; i < 10; i += 1) metrics.consume({ ts: f.context.Date.now(), key: "a", expectedKeys: ["a"], correct: true });
  f.advance(59000);
  assert.equal(metrics.summary().kpm, 10);
  assert.equal(metrics.summary(undefined, 60).kpm, 10);
});

test("pauses exclude elapsed time and rhythm intervals; grades have no speed fields", () => {
  const f = fixture(); const m = f.context.MetricsEngine.createSession({ mode: "jissen" });
  f.advance(1000); m.consume({ ts: f.context.Date.now(), key: "a", correct: true });
  m.setPaused(true); f.advance(59000); m.consume({ ts: f.context.Date.now(), key: "a", correct: true });
  m.setPaused(false); f.advance(1000);
  assert.equal(m.summary().correct, 1); assert.equal(m.summary().kpm, 30);
  const grade = f.context.MetricsEngine.createSession({ mode: "training" }).summary();
  assert.equal("kpm" in grade, false); assert.equal("bestKpm" in grade, false);
});

test("selection and replay cannot regress unlocked stages or dan", () => {
  const { context: c } = fixture(); const s = c.SaveManager;
  s.create("しのび", "kyu5"); s.update((data) => { data.currentStage = "nyumon1"; });
  assert.equal(s.stageUnlocked("kyu5"), true); assert.equal(s.stageUnlocked("kyu4"), false);
  s.grantStageClear("kyu10", { acc: 1 }); assert.equal(s.ensure().unlockedStage, "kyu5");
  s.update((data) => { data.dan = "jonin"; }); s.grantStageClear("kyu1", { acc: 1 });
  assert.equal(s.ensure().dan, "jonin");
});

test("old saves migrate practice gates and invalid settings use real defaults", () => {
  const { context: c, values } = fixture();
  const save = plain(c.SaveManager.create("しのび", "kyu1"));
  delete save.unlockedStage; delete save.practicedDans;
  save.dan = "chunin"; save.practicedStages = ["jissen", "kyu1"];
  save.settings = { se: "invalid", voice: null, teacherMode: "true" };
  values.set(c.SaveManager.STORAGE_KEY, JSON.stringify(save));
  const restored = c.SaveManager.load();
  assert.deepEqual(plain(restored.practicedDans), ["chunin"]);
  assert.equal(restored.settings.se, true); assert.equal(restored.settings.voice, true);
  assert.equal(restored.settings.teacherMode, false); assert.equal(restored.settings.kanjiDisplay, true);
  save.dan = "none"; save.currentStage = "nyumon1"; save.practicedStages = ["kyu7"];
  values.set(c.SaveManager.STORAGE_KEY, JSON.stringify(save));
  assert.equal(c.SaveManager.load().unlockedStage, "kyu7");
});

test("quota fallback is authoritative when reads still work", () => {
  const { context: c } = fixture({ quota: true });
  c.SaveManager.create("しのび", "kyu10"); c.SaveManager.markPracticed("kyu10");
  assert.equal(c.SaveManager.load().name, "しのび");
  assert.equal(c.SaveManager.load().practicedStages.includes("kyu10"), true);
  assert.equal(c.SaveManager.storageStatus().persistent, false);
});

test("corrupted storage is retained until explicit recovery", () => {
  const { context: c, values } = fixture();
  values.set(c.SaveManager.STORAGE_KEY, "{bad-json");
  c.SaveManager.ensure(); c.SaveManager.setSetting("se", false);
  assert.equal(values.get(c.SaveManager.STORAGE_KEY), "{bad-json");
  assert.ok(c.SaveManager.storageStatus().warning);
  c.SaveManager.create("しのび", "kyu10");
  assert.equal(JSON.parse(values.get(c.SaveManager.STORAGE_KEY)).name, "しのび");
});

test("all events reach the sync adapter exactly once", () => {
  const { context: c } = fixture(); const calls = []; let flushes = 0;
  c.SaveManager.create("しのび", "kyu10");
  c.SaveManager.setSyncAdapter({ onEvent: (entry) => calls.push(entry.type), flush: () => { flushes += 1; } });
  c.SaveManager.grantStageClear("kyu10", { acc: 1 }); c.SaveManager.grantDan("chunin", { acc: 1 });
  c.SaveManager.grantNickname("seijaku"); c.SaveManager.logEvent("session_end", { correct: 1 }); c.SaveManager.flush();
  assert.deepEqual(calls, ["scroll_get", "kyu_pass", "dan_pass", "nickname_get", "session_end"]);
  assert.equal(flushes, 1);
});

test("teacher play cannot mutate progress or emit events", () => {
  const { context: c } = fixture(); const s = c.SaveManager;
  s.create("しのび", "kyu5"); s.grantStageClear("kyu10", { acc: 1 }); s.setSetting("teacherMode", true);
  const before = plain(s.ensure()); let events = 0; s.setSyncAdapter({ onEvent: () => { events += 1; } });
  const summary = { correct: 100, miss: 1, mode: "jissen", kpm: 120, rhythm: "不動", maxCombo: 100, keyStats: {} };
  s.grantStageClear("kyu1", { acc: 1 }); s.grantDan("kage", {}); s.addSessionSummary("kyu5", summary, 10);
  s.markPracticed("kyu5"); s.logEvent("kyu_fail", {}); s.grantNickname("senbon"); s.updateBanzukeBest("michi-genin", { score: 100, tier: "月光" });
  c.AchievementManager.checkSession(summary, { exam: true, passed: true, dan: true, firstTry: true });
  s.update((data) => { data.totals.correct += 100; data.settings.voice = false; }, { allowTeacherWrite: true });
  const allowed = plain(before); allowed.settings.voice = false;
  assert.deepEqual(plain(s.ensure()), allowed); assert.equal(events, 0);
  s.setSetting("se", false); assert.equal(s.ensure().settings.se, false);
  s.setSetting("teacherMode", false); assert.equal(s.ensure().settings.teacherMode, false);
});

function finishGardenPractice(s) {
  const summary = { mode: "training", correct: 1, miss: 0, accuracy: 1, rhythm: "静", maxCombo: 1, keyStats: {}, unitStats: {}, confusions: {} };
  const event = { id: "nyumon1", stageId: "nyumon1", mode: summary.mode, purpose: "practice", completed: true,
    correct: summary.correct, miss: summary.miss, acc: summary.accuracy, rhythm: summary.rhythm, maxCombo: 1, words: 1, keyStats: {}, readings: [], delivered: 0 };
  s.addSessionSummary(event.stageId, summary, event.words, { growsGarden: true, event });
  return event.gardenGrowth || null;
}

test("garden offers three distinct plants with named growth stages", () => {
  const { context: c } = fixture();
  const plants = c.GARDEN_DATA.plants;
  assert.ok(Array.isArray(plants)); assert.equal(plants.length, 3);
  assert.equal(new Set(plants.map((plant) => plant.id)).size, 3);
  for (const { id, label, stages } of plants) {
    assert.match(id, /\S/); assert.match(label, /\S/);
    assert.ok(Array.isArray(stages) && stages.length >= 2, id);
    for (const stage of stages) assert.match(stage, /\S/, id);
  }
});

test("garden grows only the selected plant, one step at a time up to its own cap", () => {
  const { context: c, advance } = fixture(); const s = c.SaveManager;
  const plants = c.GARDEN_DATA.plants; const growth = {};
  // Give one plant a different cap so a shared hard-coded maximum cannot pass.
  plants[1].stages.push("extra stage");
  s.create("しのび", "nyumon1");
  assert.equal(finishGardenPractice(s), null);
  for (const { id } of plants) {
    s.selectGardenPlant(id); s.selectGardenPlant("not-a-plant");
    assert.deepEqual(plain(finishGardenPractice(s)), { id, stage: 1 });
    growth[id] = 1;
    assert.deepEqual(plain(s.load().garden), { selected: id, growth });
  }
  advance(90 * 86400000);
  assert.deepEqual(plain(s.load().garden), { selected: plants[plants.length - 1].id, growth });
  for (const { id, stages } of plants) {
    s.selectGardenPlant(id);
    for (let stage = 2; stage < stages.length; stage += 1) {
      assert.deepEqual(plain(finishGardenPractice(s)), { id, stage });
    }
    growth[id] = stages.length - 1;
    assert.equal(finishGardenPractice(s), null);
    assert.deepEqual(plain(s.load().garden), { selected: id, growth });
  }
});

test("full backup restores the selected garden plant and independent growth", () => {
  const { context: c } = fixture(); const s = c.SaveManager;
  const [a, b] = c.GARDEN_DATA.plants;
  s.create("しのび", "nyumon1"); s.selectGardenPlant(a.id); finishGardenPractice(s); s.selectGardenPlant(b.id);
  const expected = { selected: b.id, growth: { [a.id]: 1, [b.id]: 0 } };
  const backup = s.exportBackup();
  assert.deepEqual(JSON.parse(backup).save.garden, expected);
  s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.load().garden), expected);
  assert.deepEqual(plain(finishGardenPractice(s)), { id: b.id, stage: 1 });
});

test("garden practice writes nothing in teacher mode and saves growth with the session in one write otherwise", () => {
  const { context: c } = fixture(); const s = c.SaveManager;
  const [a, b] = c.GARDEN_DATA.plants;
  s.create("しのび", "nyumon1"); s.selectGardenPlant(a.id); s.setSetting("teacherMode", true);
  const before = plain(s.load()); let writes = 0;
  const setItem = c.localStorage.setItem;
  c.localStorage.setItem = (key, value) => { writes += 1; setItem(key, value); };
  s.selectGardenPlant(b.id);
  assert.equal(finishGardenPractice(s), null);
  assert.equal(writes, 0); assert.deepEqual(plain(s.load()), before);
  s.setSetting("teacherMode", false); writes = 0;
  assert.deepEqual(plain(finishGardenPractice(s)), { id: a.id, stage: 1 });
  assert.equal(writes, 1);
  const after = s.load();
  assert.equal(after.totals.correct, before.totals.correct + 1); assert.equal(after.garden.growth[a.id], 1);
});

test("legacy and corrupted garden data normalize without losing the player's save", () => {
  const { context: c, values } = fixture(); const s = c.SaveManager;
  const [a, b, d] = c.GARDEN_DATA.plants;
  const legacy = plain(s.create("しのび", "kyu5")); delete legacy.garden;
  function loadGarden(fields) {
    values.set(s.STORAGE_KEY, JSON.stringify({ ...legacy, ...fields }));
    const loaded = s.load();
    assert.equal(loaded.name, legacy.name); assert.equal(loaded.currentStage, legacy.currentStage);
    return plain(loaded.garden);
  }
  for (const fields of [{}, { garden: null }, { garden: [] }]) {
    assert.deepEqual(loadGarden(fields), { selected: "", growth: {} });
  }
  assert.deepEqual(loadGarden({ garden: { selected: a.id, growth: "bad" } }), { selected: a.id, growth: { [a.id]: 0 } });
  const damaged = { selected: "unknown", growth: { [a.id]: 999, [b.id]: -1, [d.id]: "2", unknown: 1 } };
  assert.deepEqual(loadGarden({ garden: damaged }), { selected: "", growth: { [a.id]: a.stages.length - 1, [b.id]: 0, [d.id]: 0 } });
  assert.equal(finishGardenPractice(s), null);
  s.selectGardenPlant(b.id); assert.deepEqual(plain(finishGardenPractice(s)), { id: b.id, stage: 1 });
});

test("streak follows JST today/yesterday/gap and starts at actual practice", () => {
  const f = fixture(); const s = f.context.SaveManager; s.create("しのび", "kyu10");
  assert.equal(s.ensure().streak.days, 0);
  s.markPracticed("kyu10"); s.markPracticed("kyu10"); assert.equal(s.ensure().streak.days, 1);
  f.advance(86400000); s.markPracticed("kyu10"); assert.equal(s.ensure().streak.days, 2);
  f.advance(172800000); s.markPracticed("kyu10"); assert.equal(s.ensure().streak.days, 1);
});

test("all nickname condition types have live evaluators", () => {
  const { context: c } = fixture(); const s = c.SaveManager;
  for (const item of c.NICKNAME_DATA) assert.ok(c.AchievementManager.supportedTypes.includes(item.cond.type));
  s.create("しのび", "kyu1"); s.grantStageClear("kyu1", { acc: 1 });
  c.AchievementManager.checkSession({ mode: "exam", miss: 0, accuracy: 1, correct: 100, maxCombo: 100 }, { exam: true, passed: true, guideLevel: 0, phase: "kata", dan: true, firstTry: true });
  for (const id of ["kaiden", "seijaku", "kaigan", "kanzen", "ippatsu", "hyakuren"]) assert.ok(s.ensure().nicknames.includes(id), id);
  c.AchievementManager.checkSession({ mode: "jissen", kpm: 100000, elapsedSeconds: 0.01 });
  assert.equal(s.ensure().nicknames.includes("onsoku"), false);
});

test("complete backup round trips and rejects malformed files before writing", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu5");
  s.grantStageClear("kyu10", { acc: 1 }); s.addSessionSummary("kyu5", { correct: 5, miss: 1, mode: "training", maxCombo: 5, rhythm: "静", keyStats: { a: { attempts: 6, misses: 1, sumLatency: 500, recent: [true, false] } } }, 1);
  s.updateBanzukeBest("michi-genin", { score: 100, tier: "月光" });
  const before = plain(s.ensure()); const backup = s.exportBackup(); s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.ensure()), before);
  const invalid = JSON.parse(backup); invalid.save.totals.correct = -1;
  assert.throws(() => s.restoreBackup(JSON.stringify(invalid))); assert.deepEqual(plain(s.ensure()), before);
});

test("short recovery codes preserve represented fields and detect corruption", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu2");
  s.update((data) => { data.dan = "chunin"; data.scrolls = ["kamae"]; data.nicknames = ["godo", "hyakuren"]; data.totals.correct = 12300; data.totals.keys = 12300; data.streak.days = 7; });
  const code = s.exportCode(); const before = plain(s.ensure()); s.reset(); const after = s.restoreCode(code, before.name);
  for (const field of ["currentStage", "dan"]) assert.deepEqual(plain(after[field]), before[field]);
  for (const field of ["scrolls", "nicknames"]) assert.deepEqual(plain(after[field]).sort(), before[field].slice().sort());
  assert.equal(after.totals.correct, before.totals.correct); assert.equal(after.streak.days, 7);
  assert.throws(() => s.restoreCode(`み${code.slice(1)}`));
});

test("grade weak review never introduces keys from the independent alphabet track", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu5");
  s.update((data) => { data.keyStats = { m: { attempts: 30, misses: 20, sumLatency: 1, recent: [] }, y: { attempts: 30, misses: 29, sumLatency: 1, recent: [] } }; });
  const stage = c.CURRICULUM_DATA.stages.find((item) => item.id === "kyu5");
  const keys = new Set(c.CURRICULUM_DATA.stages.filter((item) => item.type === "kyu").slice(0, 6).flatMap((item) => item.newKeys));
  const items = c.TrainingManager.buildReviewItems(stage);
  assert.equal(items.length, 10); for (const item of items) assert.equal(c.InputEngine.isTypeable(item.text, keys), true);
  assert.ok(items.some((item) => c.InputEngine.preferredRomaji(item.text).includes("m")));
});

test("adaptive review exhausts a unique pool before repeating", () => {
  const { context: c } = fixture();
  for (let i = 0; i < 30; i += 1) {
    const items = c.TrainingManager.adaptiveItems(["あ", "か", "さ", "た"], ["k"], 4, "word");
    assert.equal(items[0].text, "か");
    assert.equal(new Set(items.map((item) => item.text)).size, 4);
  }
});

test("integrity rejects invalid vocabulary with a stage-specific cause", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ninda-invalid-data-"));
  fs.cpSync(path.join(root, "data"), path.join(directory, "data"), { recursive: true });
  fs.mkdirSync(path.join(directory, "js"));
  fs.mkdirSync(path.join(directory, "scripts"));
  for (const name of ["input-engine.js", "achievement-manager.js"]) fs.copyFileSync(path.join(root, "js", name), path.join(directory, "js", name));
  fs.copyFileSync(path.join(root, "scripts/check-data-integrity.mjs"), path.join(directory, "scripts/check-data-integrity.mjs"));
  fs.appendFileSync(path.join(directory, "data/words/kyu5-words.js"), '\nKYU5_WORDS.words.push("ゆき");\n');
  const result = spawnSync(process.execPath, ["scripts/check-data-integrity.mjs"], { cwd: directory, encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 1);
  assert.match(result.stdout + result.stderr, /\[kyu5\]/);
});

test("spaced reviews follow JST dates, advance once per day and never punish absence", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu4");
  const event = { id: "kyu4", stageId: "kyu4", mode: "training", purpose: "practice", completed: true, correct: 20, miss: 0, acc: 1, rhythm: "静", readings: [] };
  const save = s.ensure(); save.practicedStages.push("kyu4"); c.LearningManager.applySession(save, event, "2026-10-03");
  assert.equal(save.learning.reviews.kyu4.due, "2026-10-04");
  c.LearningManager.applySession(save, { ...event, purpose: "review" }, "2026-10-04");
  assert.equal(save.learning.reviews.kyu4.due, "2026-10-07");
  c.LearningManager.applySession(save, { ...event, purpose: "review" }, "2026-10-04");
  assert.equal(save.learning.reviews.kyu4.step, 1);
  c.LearningManager.applySession(save, { ...event, purpose: "mini" }, "2026-10-05");
  assert.equal(save.learning.reviews.kyu4.due, "2026-10-07");
  const missions = plain(save.learning.missions); const plan = c.LearningManager.plan(save, "2026-11-01");
  assert.equal(plan[0].purpose, "review"); assert.deepEqual(plain(save.learning.missions), missions);
});

test("mini drills respect cumulative grade keys and independent alphabet track", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu4");
  let save = s.ensure(); assert.ok(c.LearningManager.drillItems("kyu4", "musubi", save).length);
  assert.equal(c.LearningManager.drillItems("kyu4", "bunshin", save).length, 0);
  save.confusions = { "f>j": 10, "a>z": 15 };
  const items = c.LearningManager.drillItems("kyu9", "pair", save);
  assert.ok(items.length); for (const item of items) assert.equal(c.InputEngine.isTypeable(item.text, c.LearningManager.stageSets("kyu9").keys), true);
  assert.equal(c.LearningManager.drillItems("nyumon1", "musubi", save).length, 0);
});

test("lesson files validate content, rights, duplicates, size and unlocked kana/keys", () => {
  const { context: c } = fixture(); const parse = c.LearningManager.parseLesson;
  const data = { format: "ninda-do-lesson", v: 1, title: "ことば", stageId: "kyu5", kind: "word", items: ["ねこ", "はな"], rights: "original-or-permitted" };
  const valid = parse(data); assert.match(valid.id, /^lesson-/); assert.equal(parse(JSON.stringify(valid)).id, valid.id);
  for (const change of [{ items: ["ゆき"] }, { items: ["ねこ", "ねこ"] }, { items: ["<script>"] }, { title: "<img>" }, { rights: "" }, { items: ["がっこう"] }]) assert.throws(() => parse({ ...data, ...change }));
  assert.throws(() => parse(" ".repeat(102401)));
  assert.throws(() => parse({ ...data, stageId: "kyu10", kind: "in", items: ["fa"] }));
  assert.equal(parse({ ...data, stageId: "nyumon4", kind: "letter", items: ["z"] }).items[0], "z");
});

test("unit and confusion statistics share the single event pipeline", () => {
  const { context: c } = fixture(); const m = c.MetricsEngine.createSession({ mode: "training" });
  m.consume({ ts: 1, kana: "ん", key: "a", expectedKeys: ["n"], correct: false });
  m.consume({ ts: 2, kana: "ん", key: "n", expectedKeys: ["n"], correct: true });
  assert.deepEqual(plain(m.summary().unitStats["ん"]), { attempts: 2, misses: 1 });
  assert.equal(m.summary().confusions["n>a"], 1); assert.equal("kpm" in m.summary(), false);
});

test("new learning, game and lesson records remain read-only in teacher mode", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu5");
  s.setSetting("teacherMode", true); const before = plain(s.ensure());
  s.addSessionSummary("kyu5", { mode: "training", correct: 20, miss: 0, keyStats: {}, unitStats: { a: { attempts: 20, misses: 0 } }, confusions: {} }, 1,
    { event: { completed: true, correct: 20, miss: 0, acc: 1, stageId: "kyu5", mode: "training", delivered: 5, readings: [c.LearningManager.readingEntries()[0].kana] } });
  s.updateCourierBest("sato-bin", 100, 5); s.update((data) => { data.learning.lessonPack = {}; });
  assert.deepEqual(plain(s.ensure()), before);
  s.setSetting("textSize", "large"); assert.equal(s.ensure().settings.textSize, "large");
  assert.deepEqual(plain(s.ensure().learning), before.learning);
});

test("courier unlocks, accuracy-weighted scoring and best updates are deterministic", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  assert.equal(c.NinjaGameManager.unlocked(c.GAME_DATA.courses[0], s.ensure()), false);
  s.update((data) => { data.dan = "genin"; });
  assert.equal(c.NinjaGameManager.unlocked(c.GAME_DATA.courses[0], s.ensure()), true);
  assert.equal(c.NinjaGameManager.unlocked(c.GAME_DATA.courses[1], s.ensure()), false);
  assert.equal(c.NinjaGameManager.score(101, 0.9), 91);
  assert.equal(s.updateCourierBest("sato-bin", 100, 8).updated, true);
  assert.equal(s.updateCourierBest("sato-bin", 90, 10).updated, false);
  assert.equal(s.ensure().best.courier["sato-bin"].words, 8);
  for (const course of c.GAME_DATA.courses) assert.ok(c.NinjaGameManager.pool(course).length >= 5);
  const before = plain(s.ensure()); const backup = s.exportBackup(); s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.ensure()), before);
});

test("lantern progress charges every second clean delivery and stops charging at three lights", () => {
  assert.ok(scripts.includes("js/courier-lantern.js"), "lantern helper must load in the page and VM fixture");
  const { context: c } = fixture();
  assert.equal(c.GAME_DATA.lantern.seconds, 30); assert.equal(c.GAME_DATA.lantern.bonusSeconds, 4);
  for (const [total, lights, charge] of [[0, 0, 0], [1, 0, 1], [2, 1, 0], [3, 1, 1], [4, 2, 0],
    [5, 2, 1], [6, 3, 0], [7, 3, 0], [100, 3, 0]]) {
    assert.deepEqual(plain(c.CourierLantern.progress(total)), { lights, charge }, `clean total ${total}`);
  }
});

test("lantern progress uses the configured threshold and cap", () => {
  const { context: c } = fixture();
  Object.assign(c.GAME_DATA.lantern, { cleanPerLight: 3, maxLights: 2 });
  for (const [total, lights, charge] of [[2, 0, 2], [3, 1, 0], [5, 1, 2], [6, 2, 0], [7, 2, 0], [9, 2, 0]]) {
    assert.deepEqual(plain(c.CourierLantern.progress(total)), { lights, charge }, `clean total ${total}`);
  }
});

test("lantern delivery bests improve independently on all three courses and survive full backup", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  const courses = c.GAME_DATA.courses; assert.equal(courses.length, 3);
  const expected = {};
  for (const [index, { id }] of courses.entries()) {
    const first = index + 2; const best = first + 3;
    assert.deepEqual(plain(s.updateLanternBest(id, 0)), { previous: 0, best: 0, updated: false });
    assert.deepEqual(plain(s.updateLanternBest(id, first)), { previous: 0, best: first, updated: true });
    assert.deepEqual(plain(s.updateLanternBest(id, best)), { previous: first, best, updated: true });
    for (const delivered of [best, best - 1]) {
      assert.deepEqual(plain(s.updateLanternBest(id, delivered)), { previous: best, best, updated: false });
    }
    expected[id] = best;
  }
  const backup = s.exportBackup(); assert.deepEqual(JSON.parse(backup).save.best.lanternCourier, expected);
  s.reset(); s.restoreBackup(backup); assert.deepEqual(plain(s.load().best.lanternCourier), expected);
});

test("teacher lantern results report the saved best without writing or publishing progress", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  const [a, b] = c.GAME_DATA.courses;
  s.updateLanternBest(a.id, 4); s.setSetting("teacherMode", true);
  const before = plain(s.load()); let writes = 0; let events = 0;
  const setItem = c.localStorage.setItem;
  c.localStorage.setItem = (key, value) => { writes += 1; setItem(key, value); };
  s.setSyncAdapter({ onEvent: () => { events += 1; } });
  assert.deepEqual(plain(s.updateLanternBest(a.id, 9)), { previous: 4, best: 4, updated: false });
  assert.deepEqual(plain(s.updateLanternBest(b.id, 9)), { previous: 0, best: 0, updated: false });
  assert.equal(writes, 0); assert.equal(events, 0); assert.deepEqual(plain(s.load()), before);
});

test("legacy courier saves gain only private delivery counts, leaving replays and codes unchanged", () => {
  const { context: c, values } = fixture(); const s = c.SaveManager; const g = c.NinjaGameManager;
  s.create("しのび", "kyu1");
  const course = c.GAME_DATA.courses[0];
  s.updateCourierBest(course.id, 100, 8);
  assert.equal(s.saveCourierReplay(course.id, { v: 1, seed: 7, signature: g.signature(course), times: [1000], score: 100 }), true);
  const legacy = plain(s.load()); delete legacy.best.lanternCourier;
  values.set(s.STORAGE_KEY, JSON.stringify(legacy));
  const expected = plain(legacy); expected.best.lanternCourier = {};
  assert.deepEqual(plain(s.load()), expected);
  const challenge = g.exportChallenge(course.id, 7); const recovery = s.exportCode();
  let events = 0; s.setSyncAdapter({ onEvent: () => { events += 1; } });
  s.updateLanternBest(course.id, 12); expected.best.lanternCourier[course.id] = 12;
  assert.deepEqual(plain(s.load()), expected); assert.equal(events, 0);
  assert.equal(g.exportChallenge(course.id, 7), challenge); assert.equal(s.exportCode(), recovery);
});

test("missions, reading and lesson completion persist only completed sessions and survive backup", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  const reading = c.LearningManager.readingEntries()[0].kana;
  const summary = { mode: "training", correct: 10, miss: 0, rhythm: "静", keyStats: {}, unitStats: {}, confusions: {} };
  const event = { id: "kyu1", stageId: "kyu1", mode: "training", purpose: "review", completed: true, correct: 10, miss: 0, acc: 1, rhythm: "静", readings: [reading], lessonId: "lesson-1234" };
  for (let i = 0; i < 3; i += 1) s.addSessionSummary("kyu1", summary, 1, { event });
  assert.ok(s.ensure().learning.missions.includes("gate")); assert.ok(s.ensure().learning.missions.includes("bridge"));
  assert.ok(s.ensure().learning.missions.includes("garden"));
  assert.equal(s.ensure().learning.readings.length, 1); assert.deepEqual(plain(s.ensure().learning.completedLessons), ["lesson-1234"]);
  const before = plain(s.ensure().learning);
  s.addSessionSummary("kyu1", summary, 1, { partial: true, event: { ...event, completed: false } });
  assert.deepEqual(plain(s.ensure().learning), before);
  const backup = s.exportBackup(); s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.ensure().learning), before);
});

test("seeded courier blocks reproduce full order, exhausting pools before repeats", () => {
  const { context: c } = fixture(); const game = c.NinjaGameManager;
  for (const course of c.GAME_DATA.courses) {
    const a = game.sequence(course, 123456); const b = game.sequence(course, 123456);
    for (let i = 0; i < 4; i += 1) {
      const batch = plain(a()); assert.deepEqual(batch, plain(b()));
      assert.equal(new Set(batch.map((item) => item.text)).size, game.pool(course).length);
    }
    assert.notDeepEqual(plain(game.sequence(course, 123456)()), plain(game.sequence(course, 987654)()));
  }
  assert.throws(() => game.sequence(c.GAME_DATA.courses[0], -1));
  assert.throws(() => game.sequence(c.GAME_DATA.courses[0], 4294967296));
});

test("shared codes detect corruption and content revisions without carrying progress", () => {
  const { context: c } = fixture(); const game = c.NinjaGameManager;
  c.SaveManager.create("しのび", "kyu1"); const before = plain(c.SaveManager.ensure());
  for (const course of c.GAME_DATA.courses) for (const seed of [0, 1, 4294967295]) {
    const code = game.exportChallenge(course.id, seed);
    assert.deepEqual(plain(game.parseChallenge(` ${code.toLowerCase()} `)), { courseId: course.id, seed, code });
    assert.throws(() => game.parseChallenge(code + "A"));
    assert.throws(() => game.parseChallenge(code.replace("ND1", "ND2")));
  }
  const old = game.exportChallenge("sato-bin", 1); c.GAME_DATA.travel.baseSeconds += 1;
  assert.throws(() => game.parseChallenge(old), /版/);
  assert.deepEqual(plain(c.SaveManager.ensure()), before);
});

test("replays are bounded and pause-adjusted; teacher writes and invalid records are rejected", () => {
  const { context: c } = fixture(); const s = c.SaveManager; const g = c.NinjaGameManager;
  s.create("しのび", "kyu1"); const course = c.GAME_DATA.courses[0];
  const record = { v: 1, seed: 7, signature: g.signature(course), times: [1000, 5000], score: 30 };
  assert.equal(s.saveCourierReplay(course.id, record), true);
  assert.equal(s.saveCourierReplay(course.id, { ...record, times: [5000, 1000] }), false);
  assert.equal(s.saveCourierReplay(course.id, { ...record, times: [60001] }), false);
  assert.equal(s.saveCourierReplay(course.id, { ...record, times: Array(501).fill(1000) }), false);
  assert.equal(g.ghostProgress(record, 0.5, [{ text: "あい" }]).delivered, 0);
  assert.equal(g.ghostProgress(record, 2, [{ text: "あい" }, { text: "うえ" }]).delivered, 1);
  assert.equal(g.ghostProgress(record, 6, []).delivered, 2);
  const backup = s.exportBackup(); s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.ensure().game.replays[course.id]), record);
  s.setSetting("teacherMode", true); const before = plain(s.ensure());
  assert.equal(s.saveCourierReplay(course.id, { ...record, seed: 8 }), false);
  s.equipOutfit("head-moon"); assert.deepEqual(plain(s.ensure()), before);
});

test("accuracy unlocks a lasting shortcut independently of typing speed", () => {
  const { context: c } = fixture(); const g = c.NinjaGameManager;
  assert.equal(g.opensShortcut(2, { combo: 19, accuracy: 1 }), false);
  assert.equal(g.opensShortcut(3, { combo: 5, accuracy: 0.98 }), true);
  assert.equal(g.opensShortcut(3, { combo: 5, accuracy: 0.97 }), false);
  assert.equal(g.opensShortcut(0, { combo: 20, accuracy: 0.5 }), true);
  assert.equal(g.routeFor(0, false).id, "roof"); assert.equal(g.routeFor(2, false).id, "bamboo");
  assert.equal(g.routeFor(4, false).id, "bridge"); assert.equal(g.routeFor(3, true).id, "garden");
});

test("cosmetic rewards persist without penalties, performance effects or teacher progress writes", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  assert.deepEqual(plain(s.ensure().game.owned), ["head-ai", "belt-ai", "bag-plain"]);
  s.equipOutfit("head-moon"); assert.equal(s.ensure().game.equipped.head, "head-ai");
  const summary = { mode: "training", correct: 40, miss: 0, maxCombo: 40, keyStats: {}, unitStats: {}, confusions: {} };
  const event = { completed: true, mode: "training", stageId: "kyu1", purpose: "review", correct: 40, miss: 0, acc: 1, maxCombo: 40, delivered: 4 };
  for (let i = 0; i < 3; i += 1) s.addSessionSummary("kyu1", summary, 1, { event });
  for (const id of ["head-moon", "head-leaf", "belt-plum", "belt-wave", "bag-wave"]) assert.ok(s.ensure().game.owned.includes(id));
  s.equipOutfit("head-moon"); assert.equal(s.ensure().game.equipped.head, "head-moon");
  const owned = plain(s.ensure().game.owned);
  s.addSessionSummary("kyu1", { ...summary, correct: 0, miss: 10 }, 0, { event: { ...event, correct: 0, miss: 10, acc: 0, delivered: 0 } });
  assert.deepEqual(plain(s.ensure().game.owned), owned);
  const before = plain(s.ensure()); s.setSetting("teacherMode", true);
  s.addSessionSummary("kyu1", summary, 1, { event }); s.setSetting("teacherMode", false);
  assert.deepEqual(plain(s.ensure()), before);
});

test("coaching selects this session's kana or key issue and only introduced drills", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu2");
  const base = { keyStats: {}, confusions: {}, unitStats: {} };
  assert.equal(c.LearningManager.advice({ ...base, unitStats: { "ん": { attempts: 4, misses: 2 } } }, "kyu4").drill, "musubi");
  assert.equal(c.LearningManager.advice({ ...base, unitStats: { "っ": { attempts: 4, misses: 2 } } }, "kyu2").drill, "bunshin");
  assert.equal(c.LearningManager.advice({ ...base, unitStats: { "しゃ": { attempts: 4, misses: 2 } } }, "kyu2").drill, "henge");
  s.update((data) => { data.confusions["f>j"] = 2; });
  assert.equal(c.LearningManager.advice({ ...base, confusions: { "f>j": 2 } }, "kyu10").drill, "pair");
  s.update((data) => { data.confusions["a>s"] = 100; });
  const coach = c.LearningManager.advice({ ...base, confusions: { "f>j": 2 } }, "kyu9");
  assert.equal(coach.pair, "f>j");
  assert.ok(c.LearningManager.drillItems("kyu9", "pair", s.ensure(), coach.pair).every((item) => /^[fj]+$/.test(item.text)));
  assert.equal(c.LearningManager.drillItems("kyu10", "pair", s.ensure(), "f>a").length, 0);
  assert.equal(c.LearningManager.advice({ ...base, keyStats: { f: { attempts: 4, misses: 1 } } }, "kyu10").review, true);
  assert.equal(c.LearningManager.advice({ ...base, unitStats: { "ん": { attempts: 4, misses: 2 } } }, "kyu7").drill, undefined);
  let captured;
  vm.runInContext("NindaApp.closeMenuModal=()=>{};NindaApp.showScreen=()=>{};", c);
  c.TrainingManager.startRunner = (config) => { captured = config; };
  c.LearningManager.runPractice("nyumon2", "review", undefined, { key: "f" });
  assert.ok(captured.items.every((item) => item.text === "f" && item.kind === "letter"));
});

test("legacy saves migrate cosmetics; invalid inventory and replay fields cannot change defaults", () => {
  const { context: c, values } = fixture(); const s = c.SaveManager;
  const old = plain(s.create("しのび", "kyu10")); delete old.game;
  values.set(s.STORAGE_KEY, JSON.stringify(old)); assert.deepEqual(plain(s.load().game), plain(c.NinjaGameManager.emptyProgress()));
  old.game = { owned: ["head-moon", "unknown"], equipped: { head: "head-moon", belt: "head-moon", bag: "unknown" }, replays: { "sato-bin": { seed: 1 } } };
  values.set(s.STORAGE_KEY, JSON.stringify(old)); const next = s.load().game;
  assert.equal(next.equipped.head, "head-moon"); assert.equal(next.equipped.belt, "belt-ai"); assert.equal(next.equipped.bag, "bag-plain");
  assert.deepEqual(plain(next.replays), {}); assert.equal(next.owned.includes("unknown"), false);
});

test("literature resolves audited passages verbatim and gates pending works even for teachers", () => {
  const { context: c } = fixture(); const l = c.LiteratureManager; const s = c.SaveManager;
  assert.equal(c.LITERATURE_DATA.courses.length, 4); assert.equal(l.works().length, 28);
  for (const work of l.works()) {
    const items = l.buildItems(work.id);
    assert.equal(items.length, work.passages.length);
    for (const [index, ref] of work.passages.entries()) {
      const entry = ref.ref ? c[ref.ref].items.find((item) => item.kana.startsWith(ref.starts)) : ref;
      assert.equal(items[index].text, entry.kana); assert.equal(items[index].display, entry.display);
      assert.deepEqual(plain(items[index].ruby), plain(entry.ruby)); assert.equal(items[index].source, entry.source);
      assert.equal(items[index].partIndex, index); assert.equal(items[index].partTotal, items.length);
    }
  }
  assert.equal(c.LearningManager.readingEntries().length, 59);
  s.create("しのび", "kyu1"); s.update((data) => { data.dan = "chunin"; }); assert.equal(l.unlocked(), false);
  s.update((data) => { data.dan = "jonin"; }); assert.equal(l.unlocked(), true);
  s.setSetting("teacherMode", true); assert.equal(l.unlocked(), true);
  const hidden = c.LITERATURE_DATA.works.find((work) => work.id === "misuzu-kotori");
  hidden.audit = "pending"; assert.equal(l.buildItems(hidden.id).length, 0);
  hidden.audit = "approved"; hidden.useReview = "確認待ち"; assert.equal(l.buildItems(hidden.id).length, 0);
});

test("only completed literature excerpts are recorded; backup and teacher gates preserve book progress", () => {
  const { context: c } = fixture(); const s = c.SaveManager; s.create("しのび", "kyu1");
  const summary = { mode: "training", correct: 20, miss: 1, accuracy: 20 / 21, rhythm: "静", maxCombo: 10, keyStats: {}, unitStats: {}, confusions: {} };
  const event = { completed: true, correct: 20, miss: 1, acc: 20 / 21, mode: "training", purpose: "literature", literatureId: "neko", stageId: "literature" };
  s.addSessionSummary("literature:neko:read", summary, 1, { event: { ...event, completed: false } });
  assert.deepEqual(plain(s.ensure().learning.books), {});
  s.addSessionSummary("literature:neko:read", summary, 1, { event });
  assert.deepEqual(plain(s.ensure().learning.books.neko), { date: "2026-10-03", accuracy: 20 / 21 });
  c.LITERATURE_DATA.works.find((work) => work.id === "misuzu-kotori").audit = "pending";
  s.addSessionSummary("literature:misuzu-kotori:read", summary, 1, { event: { ...event, literatureId: "misuzu-kotori" } });
  assert.equal(s.ensure().learning.books["misuzu-kotori"], undefined);
  const before = plain(s.ensure()); const backup = s.exportBackup(); s.reset(); s.restoreBackup(backup);
  assert.deepEqual(plain(s.ensure()), before);
  s.setSetting("teacherMode", true); const teacher = plain(s.ensure());
  s.addSessionSummary("literature:botchan:read", summary, 1, { event: { ...event, literatureId: "botchan" } });
  assert.deepEqual(plain(s.ensure()), teacher);
});

test("old and malformed saves normalize literature books without accepting pending work records", () => {
  const { context: c } = fixture(); const l = c.LearningManager;
  c.LITERATURE_DATA.works.find((work) => work.id === "misuzu-kotori").audit = "pending";
  assert.deepEqual(plain(l.normalizeState({}).books), {});
  const raw = { books: { neko: { date: "2026-10-03", accuracy: 1, extra: "drop" }, unknown: { date: "2026-10-03", accuracy: 1 },
    "misuzu-kotori": { date: "2026-10-03", accuracy: 1 }, botchan: { date: "bad", accuracy: 1 }, melos: { date: "2026-10-03", accuracy: 2 } } };
  assert.deepEqual(plain(l.normalizeState(raw).books), { neko: { date: "2026-10-03", accuracy: 1 } });
});

test("poem line breaks preserve ruby, escaped text and the engine's current unit", () => {
  const { context: c } = fixture(); const t = c.TrainingManager;
  const item = c.LITERATURE_DATA.works.find((work) => work.id === "misuzu-kotori").passages[0];
  const display = t.displayHtml(item.display, item.ruby, item.displayLines);
  assert.equal((display.match(/<br /g) || []).length, 1); assert.ok(display.includes("<rt>りょうて</rt>"));
  const boundary = c.InputEngine.segment(item.kanaLines[0]).length;
  const prompt = t.promptProgressHtml(item.kana, "sentence", { unitIndex: boundary }, item.kanaLines);
  assert.equal((prompt.match(/<br /g) || []).length, 1);
  assert.ok(prompt.includes('<br class="prompt-line-break"><span class="prompt-unit current">お</span>'));
  assert.equal((prompt.match(/prompt-unit current/g) || []).length, 1);
  assert.equal(t.displayHtml("<x>", [null], ["<", "x>"]), '&lt;<br class="prompt-line-break">x&gt;');
});

test("literature timed refills shuffle works but preserve each work's passage order", () => {
  const { context: c } = fixture(); c.SaveManager.create("しのび", "kyu1");
  c.SaveManager.setSetting("teacherMode", true);
  const poem = c.LITERATURE_DATA.works.find((work) => work.id === "misuzu-kotori");
  let captured;
  vm.runInContext("NindaApp.closeMenuModal=()=>{};NindaApp.showScreen=()=>{};", c);
  c.TrainingManager.sample = (pool) => pool.slice().reverse();
  c.TrainingManager.startRunner = (config) => { captured = config; };
  c.LiteratureManager.startTimed("poetry");
  assert.equal(captured.seconds, 90); assert.equal(captured.mode, "jissen");
  assert.equal(captured.literatureId, undefined);
  for (const items of [captured.items, captured.refillItems()]) {
    const sequence = items.filter((item) => item.workTitle === poem.title);
    assert.deepEqual(plain(sequence.map((item) => item.text)), plain(poem.passages.map((item) => item.kana)));
    assert.deepEqual(plain(sequence.map((item) => item.partIndex)), [0, 1, 2, 3, 4]);
  }
  c.LITERATURE_DATA.courses.find((course) => course.id === "poetry").seconds = 75;
  c.LiteratureManager.startTimed("poetry", poem.id); assert.equal(captured.seconds, 75);
  c.LiteratureManager.startWork(poem.id); assert.equal(captured.seconds, undefined);
  assert.equal(captured.literatureId, poem.id); assert.equal(captured.mode, "training");
});

test("literature integrity rejects unaudited activation, broken references and split ruby", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ninda-literature-integrity-"));
  fs.cpSync(path.join(root, "data"), path.join(directory, "data"), { recursive: true });
  fs.cpSync(path.join(root, "js"), path.join(directory, "js"), { recursive: true });
  fs.mkdirSync(path.join(directory, "scripts"));
  fs.copyFileSync(path.join(root, "scripts/check-data-integrity.mjs"), path.join(directory, "scripts/check-data-integrity.mjs"));
  const file = path.join(directory, "data/literature-data.js"); const original = fs.readFileSync(file, "utf8");
  for (const [mutation, expected] of [
    ['LITERATURE_DATA.works.find(w=>w.id==="misuzu-kotori").useReview="確認待ち";', /未確認の利用条件/],
    ['LITERATURE_DATA.works.find(w=>w.id==="neko").passages[0].starts="ないお題";', /元の名文を一意/],
    ['{const p=LITERATURE_DATA.works.find(w=>w.id==="misuzu-kotori").passages[0];p.displayLines=[p.display.slice(0,3),p.display.slice(3)];}', /改行がルビを分断/]
  ]) {
    fs.writeFileSync(file, `${original}\n${mutation}\n`);
    const result = spawnSync(process.execPath, ["scripts/check-data-integrity.mjs"], { cwd: directory, encoding: "utf8", windowsHide: true });
    assert.equal(result.status, 1); assert.match(result.stdout + result.stderr, expected);
  }
});


test("破損・版違いを新規開始とファイル復元の前に退避。容量不足なら原本を保持", () => {
  for (const raw of ['{"v":','{"v":2}']) for (const restore of [true,false]) for (const fail of [true,false]) {
    const {context:c,values}=fixture(), s=c.SaveManager, key=s.STORAGE_KEY;
    s.create("もと","kyu10");
    const backup=s.exportBackup();
    values.set(key,raw);
    const write=c.localStorage.setItem;
    c.localStorage.setItem=(k,v)=>{
      if(k===key+".broken" && fail) throw Error("quota");
      if(k===key) assert.equal(values.get(key+".broken"),raw);
      write(k,v);
    };
    assert.equal(s.load(),null);
    if (!restore) s.ensure();
    if (restore) s.restoreBackup(backup); else s.create("あたらしい","kyu10");
    s.setSetting("se",false);
    assert.equal(s.load().name,restore?"もと":"あたらしい");
    assert.equal(s.storageStatus().persistent,!fail);
    assert.equal(values.get(fail?key:key+".broken"),raw);
  }
  const {context:c,values}=fixture(), s=c.SaveManager;
  values.set(s.STORAGE_KEY+".broken","first");
  values.set(s.STORAGE_KEY,"{");
  s.create("あたらしい","kyu10");
  assert.equal(values.get(s.STORAGE_KEY+".broken"),"first");
});

test("連続破損は別々に退避し、重複と退避失敗で原文を失わない", () => {
  const {context:c,values}=fixture(), s=c.SaveManager, key=s.STORAGE_KEY;
  s.create("もと","kyu10");
  const backup=s.exportBackup();
  for (const raw of ["{","[","["]) {
    values.set(key,raw);
    assert.equal(s.load(),null);
    s.restoreBackup(backup);
    assert.equal(s.load().name,"もと");
  }
  assert.equal(values.get(key+".broken"),"{");
  assert.equal(values.get(key+".broken.2"),"[");
  assert.ok(!values.has(key+".broken.3"));
  values.set(key,"third");
  assert.equal(s.load(),null);
  const write=c.localStorage.setItem;
  c.localStorage.setItem=(k,v)=>{
    if(k===key+".broken.3") throw Error("quota");
    write(k,v);
  };
  s.restoreBackup(backup);
  s.setSetting("se",false);
  assert.equal(s.storageStatus().persistent,false);
  assert.equal(values.get(key),"third");
  assert.equal(values.get(key+".broken.2"),"[");
});

test("を は wo のみ。2級の修行と試しは1000回とも必要数を確保", () => {
  const {context:c}=fixture(), input=c.InputEngine.start("を",{});
  assert.equal(input.handleKey("o"),"miss");
  assert.equal(input.handleKey("w"),"correct");
  assert.equal(input.handleKey("o"),"done");
  const stage=c.TrainingManager.stageById("kyu2");
  for(let i=0;i<1000;i++){
    const drills=c.TrainingManager.buildTrainingItems(stage,0);
    const words=c.ExamManager.buildStageExamItems(stage);
    assert.equal(drills.length,20);
    for(const token of ["x","-"]) assert.ok(new Set(drills.filter(q=>q.text.includes(token)).map(q=>q.text)).size>=2);
    assert.equal(words.length,12);
    assert.ok(words.filter(q=>q.text.includes("ー")).length>=3);
  }
});

test("まあいは旧版・不正値はふつう。先生は保存せず、バックアップで復元", () => {
  const {context:c,values}=fixture(), s=c.SaveManager;
  s.create("しのび","kyu10");
  for(const value of [undefined,"bad"]) {
    const old=s.load();old.settings.battlePace=value;
    values.set(s.STORAGE_KEY,JSON.stringify(old));
    assert.equal(s.load().settings.battlePace,"normal");
  }
  s.setSetting("battlePace","slow");
  const backup=s.exportBackup();
  s.setSetting("battlePace","bad");
  assert.equal(s.load().settings.battlePace,"normal");
  s.restoreBackup(backup);
  s.setSetting("teacherMode",true);
  const before=values.get(s.STORAGE_KEY);
  s.setSetting("battlePace","normal");
  assert.equal(s.battlePace(s.load()),"normal");
  assert.equal(values.get(s.STORAGE_KEY),before);
  s.setSetting("teacherMode",false);
  assert.equal(s.battlePace(s.load()),"slow");
});
test("つぎの修行はおさらいを優先し、練習・試し・実戦を切り替える", () => {
  const {context:c}=fixture();
  c.SaveManager.create("てすと","kyu9");
  const save=c.SaveManager.ensure();
  const goal=()=>c.LearningManager.nextGoal(save,"2026-10-04");
  assert.equal(goal().id,"practice");
  save.practicedStages.push("kyu9");
  save.learning.reviews.kyu9={due:"2026-10-05"};
  assert.equal(goal().id,"practice");
  save.eventLog.push({type:"session_end",stageId:"kyu9",completed:true,acc:1,ts:Date.parse("2026-10-03T14:59:59Z")});
  assert.equal(goal().id,"exam");
  save.dan="genin";
  assert.equal(goal().id,"jissen");
  save.clearedStages.push("kyu10");
  save.learning.reviews.kyu10={due:"2026-10-04"};
  const before=JSON.stringify(save);
  assert.equal(goal().id,"review");
  assert.equal(goal().stage,"kyu10");
  assert.equal(JSON.stringify(save),before);
});

test("入門・壱は直近の完了が75%なら練習、85%以上なら試し。修行帳は従来どおり", () => {
  const {context:c}=fixture();
  const s=c.SaveManager, day=s.day();
  s.create("てすと","nyumon1");
  s.markPracticed("nyumon1");
  const goal=()=>c.LearningManager.nextGoal(s.ensure(),day).id;
  assert.equal(goal(),"practice");
  for(const [acc,expected] of [[.75,"practice"],[.85,"exam"],[.88,"exam"],[.75,"practice"]]){
    s.logEvent("session_end",{stageId:"nyumon1",completed:true,acc});
    assert.equal(goal(),expected);
  }
  s.logEvent("session_end",{stageId:"nyumon1",completed:false,acc:1});
  assert.equal(goal(),"practice");
  assert.equal(c.LearningManager.plan(s.ensure(),day)[0].id,"review");
  assert.equal(c.LearningManager.nextGoal(s.ensure(),s.day(86400000)).id,"practice");
});

test("未登録の段を飛ばし、期日が複数でも低正確率のおさらい後は試し。翌日は再案内", () => {
  const {context:c}=fixture(), s=c.SaveManager;
  s.create("てすと","kyu9");
  const save=s.ensure(), today="2026-10-04";
  save.practicedStages.push("kyu9");
  save.clearedStages.push("nyumon1","kyu10");
  save.learning.reviews.kyu10={due:"2026-10-03",step:0};
  save.learning.reviews.nyumon1={due:today,step:0};
  const goal=(day=today)=>c.LearningManager.nextGoal(save,day);
  const midnight=Date.parse(today+"T00:00:00+09:00");
  save.eventLog.push({type:"session_end",stageId:"kyu9",completed:true,acc:1,ts:midnight-1},
    {type:"session_end",stageId:"jissen",completed:true,ts:midnight},
    {type:"session_end",stageId:"kyu10",completed:false,ts:midnight});
  assert.equal(goal().stage,"kyu10");
  const event={type:"session_end",mode:"training",purpose:"review",id:"kyu10:review:",
    stageId:"kyu10",completed:true,acc:.75,correct:15,miss:5,ts:midnight,readings:[]};
  c.LearningManager.applySession(save,event,today);
  save.eventLog.push(event);
  assert.equal(goal().id,"exam");
  save.dan="genin";
  assert.equal(goal().id,"jissen");
  assert.equal(goal("2026-10-05").id,"review");
  assert.equal(goal("2026-10-05").stage,"kyu10");
});

test("当日、入門の通常練習が完了した場合もおさらいは案内しない", () => {
  const {context:c}=fixture(), s=c.SaveManager;
  s.create("てすと","nyumon2");
  const save=s.ensure();
  save.clearedStages.push("nyumon1");
  save.learning.reviews.nyumon1={due:s.day()};
  save.eventLog.push({type:"session_end",stageId:"nyumon1",completed:true,acc:1,ts:c.Date.now()});
  assert.equal(c.LearningManager.nextGoal(save,s.day()).id,"practice");
});

test("中間称号は保存済みの自力読みだけで決まり、漢字神は全語制覇のみ", () => {
  const {context:c}=fixture();
  const ids=c.KanjiBattleWords.poolForGrades().map(q=>q.id);
  const at=n=>c.KANJI_BATTLE_DATA.readingTitle({readIds:ids.slice(0,n)});
  let last="";
  for (const [n,title] of [[10,"読みはじめ"],[50,"読み見習い"],[100,"百語読み"],[300,"三百語読み"],[500,"五百語読み"],[1000,"千語読み"],[2000,"二千語読み"],[3000,"三千語読み"],[4747,"漢字神"]]) {
    assert.equal(at(n-1).title,last);
    assert.ok(at(n-1).label.includes("あと1語"));
    assert.equal(at(n).title,title);
    last=title;
  }
});

test("tomoshibi draws 1000 learned prompts per stage including kyu2 and kyu1", () => {
  const {context:c} = fixture();
  assert.equal(c.CURRICULUM_DATA.stages.length, 14);
  for (const stage of c.CURRICULUM_DATA.stages) {
    const keys = c.LearningManager.stageSets(stage.id).keys;
    const ref = c[stage.wordsRef];
    const pool = stage.type === "nyumon" ? ref.sections[stage.id] : [...ref.in,...ref.words,...ref.sentences];
    for (let i = 0; i < 100; i++) {
      const items = c.Tomoshibi.items(stage);
      assert.equal(items.length, 10, stage.id);
      for (const {text} of items) {
        assert.ok(pool.includes(text) && c.InputEngine.isTypeable(text, keys));
        const session = c.InputEngine.start(text);
        for (const key of c.InputEngine.preferredRomaji(text)) {
          assert.ok(keys.has(key), stage.id + text);
          session.handleKey(key);
        }
        assert.ok(session.isDone(), text);
      }
    }
  }
});

test("tomoshibi backup roundtrip, old saves, invalid counts and unknown stages", () => {
  const {context:{SaveManager:s}} = fixture();
  s.create("しのび","kyu9");
  const backup = JSON.parse(s.exportBackup());
  delete backup.save.tomoshibi;
  assert.deepEqual(plain(s.restoreBackup(JSON.stringify(backup)).tomoshibi), {lit:{},dark:[]});
  backup.save.tomoshibi = {lit:{kyu9:3,kyu8:-2,kyu7:1.1,kyu6:"3",fake:5},dark:["fake","kyu9","kyu9","kyu8"]};
  s.restoreBackup(JSON.stringify(backup));
  const saved = s.exportBackup();
  s.create("しのび","nyumon1");
  assert.deepEqual(plain(s.restoreBackup(saved).tomoshibi), {lit:{kyu9:3},dark:["kyu9"]});
});

test("mix uses only the current pool for a new learner and fills missing categories", () => {
  const {context:c} = fixture();
  const s = c.SaveManager.create("しのび","kyu9");
  const day = c.SaveManager.day();
  const draw = () => c.LearningManager.mixItems("kyu9",s,day);
  const first = draw();
  assert.equal(first.length,10);
  assert.ok(first.every(x => x.sourceType==="current" && c.KYU9_WORDS.in.includes(x.text)));
  s.confusions = {"a>s":1,"f>j":2,"a>z":5};
  s.learning.reviews.kyu10 = {due:"2099-10-03"};
  const second = draw();
  assert.equal(second.filter(x=>x.sourceType==="current").length,8);
  assert.equal(second.filter(x=>x.sourceType==="pair" && /^[fj]{3}$/.test(x.text)).length,2);
});

test("mix selects 4 weak, 2 confused and 4 due, without consuming a review", () => {
  const {context:c} = fixture();
  const s = c.SaveManager.create("しのび","kyu9");
  s.keyStats = {z:{attempts:10,misses:9},f:{attempts:10,misses:5},a:{attempts:20,misses:0}};
  s.confusions = {"f>j":2,"s>a":1};
  s.learning.reviews = {kyu10:{due:"2026-10-02"},kyu9:{due:"2026-10-03"},kyu8:{due:"2026-10-01"}};
  const before = plain(s);
  const items = c.LearningManager.mixItems("kyu9",s,"2026-10-03");
  assert.equal(items.length,10);
  assert.equal(items.filter(x=>x.sourceType==="weak" && x.text.includes("f")).length,4);
  assert.equal(items.filter(x=>x.sourceType==="pair" && /^[fj]{3}$/.test(x.text)).length,2);
  for (const id of ["kyu10","kyu9"]) assert.equal(items.filter(x=>x.sourceType==="due" && x.reviewId===id).length,2);
  assert.deepEqual(plain(s),before);
});

function checkMixOrder(items) {
  assert.equal(items.length,10);
  const counts = new Map();
  items.forEach(({text}, i) => {
    assert.notEqual(text,items[i-1]?.text);
    counts.set(text,(counts.get(text)||0)+1);
    assert.ok(counts.get(text)<=2,text);
  });
}

test("mix draws earlier f and j prompts, caps single letters and fills the rest", () => {
  const {context:c} = fixture();
  for (const [id,key] of [["kyu2","f"],["kyu1","j"],["nyumon3","f"]]) {
    const s = c.SaveManager.create("しのび",id);
    s.keyStats = {[key]:{attempts:20,misses:10}};
    for (let i=0;i<100;i++) {
      const items = c.LearningManager.mixItems(id,s,"2026-10-03");
      checkMixOrder(items);
      const weak = items.filter(item=>item.sourceType==="weak");
      if (id==="nyumon3") {
        assert.equal(weak.length,2);
        assert.ok(weak.every(item=>item.text==="f"));
        assert.equal(items.filter(item=>item.sourceType==="current").length,8);
      } else {
        assert.equal(weak.length,4);
        assert.equal(new Set(weak.map(item=>item.text)).size,4);
        assert.ok(weak.every(item=>item.text.length>1 && c.InputEngine.preferredRomaji(item.text).includes(key)));
      }
    }
  }
});

test("mix due slots stay on the current track even with overdue introductory stages", () => {
  const {context:c} = fixture();
  for (const [id,source] of [["kyu9","kyu10"],["nyumon3","nyumon1"]]) {
    const s = c.SaveManager.create("しのび",id);
    s.learning.reviews = {nyumon1:{due:"2026-09-01"},kyu10:{due:"2026-10-03"}};
    const draw = () => c.LearningManager.mixItems(id,s,"2026-10-03").filter(x=>x.sourceType==="due");
    assert.deepEqual(plain(draw().map(x=>x.reviewId)),Array(4).fill(source));
    delete s.learning.reviews[source];
    assert.equal(draw().length,0);
  }
});

test("mix counts accurate practice and calm rhythm only, preserving review and exam eligibility", () => {
  const {context:c} = fixture();
  const s = c.SaveManager.create("しのび","kyu9");
  s.learning.reviews.kyu9 = {due:"2026-10-03",last:"2026-10-02",step:1};
  const before = plain(s.learning.reviews);
  const run = (acc,rhythm,completed=true) => c.LearningManager.applySession(s,{
    stageId:"mix",purpose:"mix",mode:"training",correct:90,miss:10,acc,rhythm,completed
  },"2026-10-03");
  const counters = s.learning.counters;
  run(.89,"静"); run(1,"不動",false);
  assert.equal(counters.practice,0);
  run(.90,"静");
  assert.equal(counters.practice,1);
  assert.equal(counters.calm,1);
  run(1,"不動"); run(1,"並");
  assert.equal(counters.practice,3);
  assert.equal(counters.calm,2);
  assert.equal(counters.review,0);
  assert.deepEqual(plain(s.learning.reviews),before);
  assert.deepEqual(plain(s.practicedStages),[]);
  assert.equal(c.LearningManager.nextGoal(s,"2026-10-03").id,"practice");
});

test("mix samples 1000 ten-prompt sets at every stage with learned keys only", () => {
  const {context:c} = fixture();
  for (const stage of c.CURRICULUM_DATA.stages) {
    const s = c.SaveManager.create("しのび",stage.id);
    const keys = c.LearningManager.stageSets(stage.id).keys;
    s.keyStats = {z:{attempts:10,misses:8},f:{attempts:10,misses:5}};
    s.confusions = {"f>j":2,"z>x":9};
    s.learning.reviews[stage.id] = {due:"2026-10-03"};
    for (let i=0;i<1000;i++) {
      const items = c.LearningManager.mixItems(stage.id,s,"2026-10-03");
      checkMixOrder(items);
      for (const item of items) {
        assert.ok(item.text && c.InputEngine.isTypeable(item.text,keys), stage.id);
        assert.ok([...c.InputEngine.preferredRomaji(item.text)].every(k=>keys.has(k)),item.text);
      }
    }
  }
});

console.log(`OK system regressions: ${tests} tests`);
