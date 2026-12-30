import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkPwa } from "./check-pwa.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = fs.mkdtempSync(path.join(os.tmpdir(), "ninda-regressions-"));
const browserPath = process.env.CHROME_PATH || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].find((file) => fs.existsSync(file));
if (!browserPath || typeof WebSocket === "undefined") throw new Error("Browser tests require Chrome/Edge and Node 22+. Set CHROME_PATH if needed.");
const profile = path.join(output, "profile");
const browser = spawn(browserPath, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let ws;
let count = 0;
const filterExpression = process.argv[2] || process.env.NINDA_TEST_FILTER;
const testFilter = filterExpression ? new RegExp(filterExpression) : null;
const errors = [];
const network = [];

try {
  const portFile = path.join(profile, "DevToolsActivePort");
  const startupDeadline = Date.now() + 45000;
  while (!fs.existsSync(portFile) && Date.now() < startupDeadline && browser.exitCode === null) await delay(100);
  if (!fs.existsSync(portFile)) throw new Error(`Chrome did not open a debugging port (exit: ${browser.exitCode ?? "timeout"})`);
  const port = Number(fs.readFileSync(portFile, "utf8").split("\n")[0]);
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  ws = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let sequence = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const call = pending.get(message.id); pending.delete(message.id);
      if (!call) return;
      clearTimeout(call.timeout);
      if (message.error) call.reject(new Error(JSON.stringify(message.error))); else call.resolve(message.result);
    } else {
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails);
      if (message.method === "Network.requestWillBeSent") network.push(message.params.request.url);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, method === "Page.printToPDF" ? 60000 : 30000);
    // Chromium may exit cleanly before the close acknowledgement reaches the page socket.
    if (method === "Browser.close") browser.once("exit", (code,signal) => {
      if (!pending.delete(id)) return;
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error("Browser exited unexpectedly: "+(signal || code)));
    });
    pending.set(id, { resolve, reject, timeout }); ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  async function ready(name = "SaveManager") {
    const deadline = Date.now() + 20000;
    let state, probeError;
    do {
      try {
        state = await evaluate(`({ url: location.href, readyState: document.readyState, type: typeof ${name} })`);
        if (state.readyState === "complete" && state.type !== "undefined") return;
      } catch (error) {
        probeError = error.message;
      }
      await delay(100);
    } while (Date.now() < deadline);
    const runtimeErrors = errors.slice(-5).map(e => e.exception?.description || e.text);
    throw new Error(`Page readiness timeout waiting for ${name}: ${JSON.stringify({ ...state, probeError, runtimeErrors })}`);
  }
  async function waitForState(expression) {
    const deadline = Date.now()+5000;
    do {
      if (await evaluate(expression)) return;
      await delay(30);
    } while (Date.now()<deadline);
    assert.fail("UI state not reached: "+expression);
  }
  async function test(name, fn) { if (testFilter && !testFilter.test(name)) return; await fn(); count += 1; console.log(`OK ${name}`); }
  async function screenshot(name) {
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.writeFileSync(path.join(output, name), Buffer.from(shot.data, "base64"));
  }
  // Queue the barrier on the same renderer timer queue as nextItem, even on a busy host.
  const afterItem = () => evaluate("new Promise(done=>setTimeout(()=>done(true),TrainingManager.itemTransitionMs+1))");
  async function keys(text) { await evaluate(`for (const key of ${JSON.stringify(text)}) __key(key);`); }
  async function clickVisible(selector) {
    assert.ok(await evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      if (!button?.getClientRects().length || button.disabled || button.getAttribute('aria-disabled') === 'true') return false;
      button.click(); return true;
    })()`), `Expected an available control: ${selector}`);
  }
  async function fresh(stage = "kyu9") {
    await evaluate(`TrainingManager.stop(false); NindaApp.closeMenuModal(false); SaveManager.setSetting('teacherMode',false); SaveManager.create('てすと',${JSON.stringify(stage)}); SaveManager.setSetting('se',false); SaveManager.setSetting('voice',false);`);
  }
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__clock=0; window.__timers=new Map(); let id=0; Object.defineProperty(performance,'now',{value:()=>__clock}); window.setInterval=(fn,ms)=>{__timers.set(++id,{fn,ms,last:__clock});return id;};window.clearInterval=id=>__timers.delete(id);window.__advance=ms=>{__clock+=ms;for(const[id,t]of[...__timers])if(__timers.has(id)&&__clock-t.last>=t.ms){t.last=__clock;t.fn();}};window.__key=key=>document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));` });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `document.addEventListener("DOMContentLoaded", () => {
    if (typeof DAN_WORDS !== "undefined") window.__danPool = DAN_WORDS.words.slice();
  }, { once: true });` });
  await send("Page.navigate", { url: pathToFileURL(path.join(root, "index.html")).href }); await ready();

  await test("file startup and IME name-entry isolation", async () => {
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), true);
    assert.equal(await evaluate("document.querySelector('link[rel=manifest]') === null"), true);
    await evaluate("document.getElementById('ninjaName').dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));");
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), true);
    assert.equal(errors.length, 0);
  });

  await test("woodblock gate, village and typing guides fit without covering the current key", async () => {
    const metrics = (width,height) => send("Emulation.setDeviceMetricsOverride", {width,height,deviceScaleFactor:1,mobile:false});
    await metrics(1200,630);
    assert.equal(await evaluate("!document.getElementById('S0').hidden && !!document.getElementById('wood-print')"), true);
    await screenshot("wood-gate-og.png");
    await metrics(390,844);
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
    await screenshot("wood-gate-390.png");
    await fresh("kyu9");
    for (const [width,theme] of [[1366,"night"],[1024,"light"]]) {
      await metrics(width,768);
      await evaluate(`SaveManager.setSetting('display','${theme}');NindaApp.applyTheme();NindaApp.showScreen('S1');window.scrollTo(0,0);`);
      await screenshot(`wood-village-${width}.png`);
      await evaluate("NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',title:'9きゅう　もどりの術',items:[{text:'fjfj',kind:'in'}],guideLevel:3,mode:'training'});__key('f');");
      assert.equal(await evaluate("document.querySelector('#guideMount .key.next').dataset.key"), "j");
      assert.equal(await evaluate("document.querySelector('#guideMount [data-finger=R2]').getAttribute('fill')"), await evaluate("FINGER_DATA.fingerColors.R2"));
      assert.ok(await evaluate("document.querySelector('#progressMount').getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth"));
      assert.ok(await evaluate("document.querySelector('#guideMount').innerText.includes('みぎの ひとさしゆび') || document.querySelector('#guideMount').textContent.includes(FINGER_DATA.fingerLabels.R2)"));
      await screenshot(`wood-dojo-${width}.png`);
      assert.ok(await evaluate("(()=>{const k=document.querySelector('#guideMount .keyboard');__key('x');return document.querySelector('#guideMount .keyboard')===k;})()"));
      await evaluate("TrainingManager.stop(false)");
    }
    await metrics(1366,768);
    await evaluate("SaveManager.setSetting('display','night');SaveManager.reset();NindaApp.showScreen('S0');");
  });

  await test("tomoshibi and next goal fit the village at 1024x600 without scrolling", async () => {
    await send("Emulation.setDeviceMetricsOverride",{width:1024,height:600,deviceScaleFactor:1,mobile:false});
    await fresh("nyumon1");
    for (const [size,spacing] of [["normal","normal"],["large","wide"]]) {
      await evaluate(`SaveManager.setSetting("textSize","${size}");SaveManager.setSetting("lineSpacing","${spacing}");
        NindaApp.showScreen("S1");window.scrollTo(0,0);`);
      assert.ok(await evaluate(`scrollY===0 && ["todayButton","todayTarget","tomButton","trainingButton","examButton"].every(id=>{
        const el=document.getElementById(id),r=el.getBoundingClientRect();
        return r.height>0 && r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth
          && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      })`), size);
    }
  });

  await test("tomoshibi accepts the first physical key with the road selector focused", async () => {
    await fresh("kyu1");
    await evaluate("Tomoshibi.start('nyumon1')");
    await afterItem();
    await evaluate("document.querySelector('#tomControls select').focus()");
    const type = async key => {
      const code = key === "1" ? "Digit1" : "Key" + key.toUpperCase();
      const windowsVirtualKeyCode = key.toUpperCase().charCodeAt(0);
      await send("Input.dispatchKeyEvent",{type:"keyDown",key,code,windowsVirtualKeyCode,text:key});
      await send("Input.dispatchKeyEvent",{type:"keyUp",key,code,windowsVirtualKeyCode});
    };
    await type("1");
    assert.ok(await evaluate("document.activeElement.matches('#tomControls select') && document.activeElement.value==='nyumon1'"));
    await type(await evaluate("document.querySelector('#promptKana').textContent.trim().toLowerCase()"));
    await afterItem();
    assert.equal(await evaluate("document.querySelectorAll('.tom-lamp.lit').length"),1);
    assert.equal(await evaluate("document.querySelector('#tomControls select').value"),"nyumon1");
    await evaluate("TrainingManager.stop(true)");
  });

  await test("tomoshibi unobstructed road, unlimited misses, guides, independent progress and teacher preview", async () => {
    await fresh("nyumon1");
    const resize = (width,height) => send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await resize(1024,600);
    await evaluate(`SaveManager.setSetting('textSize','large');SaveManager.setSetting('lineSpacing','wide');
      SaveManager.setSetting('display','light');SaveManager.setSetting('reduceMotion',true);NindaApp.showScreen('S1');`);
    const stable = () => evaluate("(( {keyStats,confusions,tomoshibi,...other} )=>other)(SaveManager.ensure())");
    const before = await stable();
    const step = async () => {
      await keys(await evaluate("document.querySelector('#promptKana').textContent.trim().toLowerCase()"));
      await afterItem();
    };
    const finish = async (n=10) => {
      for(let i=0;i<n;i++) await step();
      assert.equal(await evaluate("document.querySelector('#resultModalTitle').textContent"),"10こ ともった！");
    };
    const exists = selector => evaluate(`!!document.querySelector('${selector}')?.getClientRects().length`);
    const again = () => clickVisible('[data-modal-action="again"]');
    await clickVisible("#tomButton");
    assert.equal(await evaluate("document.querySelector('#tomControls select').options.length"),4);
    assert.ok(await evaluate("['#tomMount','#promptKana','#guideMount .keyboard','#guideMount .hand-guide'].every(q=>{const r=document.querySelector(q).getBoundingClientRect();return r.top>=0 && r.height>0 && r.bottom<=innerHeight})"));
    assert.doesNotMatch(await evaluate("document.querySelector('#S2').innerText"),/残り|秒|KPM|打\/分|順位|スコア/);
    await step();
    await keys('z'.repeat(30));
    await evaluate("__advance(600000)");
    assert.equal(await evaluate("document.querySelectorAll('.tom-lamp.lit').length"),1);
    const result = () => evaluate("document.querySelector('#resultModalMount').innerText");
    await finish(9);
    assert.match(await result(), /つぎは 手の絵が きえるよ/);
    assert.deepEqual(await stable(),before);
    assert.equal(await evaluate("Object.values(SaveManager.ensure().confusions).reduce((a,b)=>a+b,0)"),30);
    assert.equal(await evaluate("Object.values(SaveManager.ensure().keyStats).reduce((a,b)=>a+b.attempts,0)"),40);
    await again();
    assert.ok(await exists("#guideMount .keyboard") && !await exists("#guideMount .hand-guide"));
    await finish();
    assert.match(await result(), /つぎは 青い灯に ちょうせん/);
    await again();
    assert.ok(await exists("#tomMount.tom-blue") && !await exists("#guideMount .keyboard"));
    await step();
    await clickVisible("#tomControls button");
    assert.ok(await exists("#guideMount .hand-guide") && !await exists("#tomMount.tom-blue"));
    await finish(9);
    assert.doesNotMatch(await result(), /つぎは/);
    assert.deepEqual(await evaluate("SaveManager.ensure().tomoshibi"),{lit:{nyumon1:3},dark:[]});
    await again(); await finish();
    assert.deepEqual(await evaluate("SaveManager.ensure().tomoshibi"),{lit:{nyumon1:4},dark:["nyumon1"]});
    await again(); await step();
    await evaluate("TrainingManager.stop(true)");
    assert.equal(await evaluate("SaveManager.ensure().tomoshibi.lit.nyumon1"),4);
    assert.deepEqual(await stable(),before);
    await evaluate("SaveManager.setSetting('teacherMode',true);NindaApp.showScreen('S1')");
    const raw = () => evaluate("localStorage.getItem('nindaDoSaveV1')");
    const initial = await raw();
    await clickVisible("#tomButton");
    assert.equal(await evaluate("document.querySelector('#tomControls select').options.length"),14);
    await finish();
    assert.doesNotMatch(await result(), /つぎは/);
    // 先生が未完走の道を試しても、次回のガイド段階は変わらない。
    await evaluate("Tomoshibi.start('nyumon2')");
    await finish();
    assert.doesNotMatch(await result(), /つぎは/);
    await again();
    assert.ok(await exists("#guideMount .hand-guide"));
    assert.equal(await raw(),initial);
    await resize(1366,768);
    await evaluate("TrainingManager.stop(true);SaveManager.setSetting('teacherMode',false);SaveManager.reset();NindaApp.showScreen('S0')");
  });

  await test("garden entry, grade practice, reload and read-only teacher preview stay free of speed", async () => {
    const plant = id => `#S8 #gardenMount [data-garden-plant=${id}]`;
    const garden = () => evaluate("SaveManager.ensure().garden");
    const noSpeed = async selector => {
      const text = await evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
      assert.doesNotMatch(text, /KPM|打\s*\/\s*分/i);
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector + " .result-speed")}) === null`), true);
    };
    const finishGrade = async () => {
      await clickVisible("#gardenPractice");
      await clickVisible("#menuModalMount [data-menu-card=training-0]");
      assert.equal(await evaluate("NindaApp.currentScreen()"), "S2");
      await noSpeed("#trainingStats");
      for (let i = 0; i < 40 && await evaluate("TrainingManager.isActive()"); i += 1) {
        const prompt = await evaluate("document.getElementById('promptKana').textContent");
        assert.match(prompt, /^[fj\s]+$/);
        await keys(prompt.replace(/\s/g, "")); await afterItem();
      }
      assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
      await noSpeed("#resultModalMount");
    };

    await clickVisible("#S0 #startKyu10");
    await clickVisible("#S1 button#openGarden");
    assert.equal((await garden()).selected, "");
    assert.equal(await evaluate("document.querySelector('#gardenPractice').disabled"), true);
    await clickVisible(plant("asagao"));
    assert.equal((await garden()).selected, "asagao");
    assert.equal((await garden()).growth.asagao, 0);
    await noSpeed("#S8");
    await finishGrade();
    const { label, stages } = await evaluate("GARDEN_DATA.plants.find(p => p.id === 'asagao')");
    const feedback = await evaluate("document.querySelector('#resultModalMount .result-garden').innerText");
    assert.ok(feedback.includes(label) && feedback.includes(stages[1]), feedback);
    assert.equal((await garden()).growth.asagao, 1);

    await send("Page.reload"); await delay(150); await ready();
    await clickVisible("#S1 button#openGarden");
    const saved = await garden();
    assert.equal(saved.selected, "asagao");
    assert.equal(saved.growth.asagao, 1);
    assert.ok(await evaluate(`document.querySelector('${plant("asagao")}').innerText.includes(${JSON.stringify(stages[1])})`));
    await clickVisible("#gardenBack");
    assert.equal(await evaluate("NindaApp.currentScreen()"), "S1");

    await evaluate("SaveManager.setSetting('teacherMode',true)");
    const before = await evaluate("SaveManager.ensure()");
    await clickVisible("#S1 button#openGarden");
    await clickVisible(plant("take"));
    assert.equal(await evaluate(`document.querySelector('${plant("take")}').getAttribute('aria-pressed')`), "true");
    await clickVisible(plant("asagao"));
    assert.ok(await evaluate(`document.querySelector('${plant("asagao")}').innerText.includes(${JSON.stringify(stages.at(-1))})`));
    await screenshot("garden-mature.png");
    assert.deepEqual(await evaluate("SaveManager.ensure()"), before);
    await finishGrade();
    assert.equal(await evaluate("document.querySelector('#resultModalMount .result-garden') === null"), true);
    assert.deepEqual(await evaluate("SaveManager.ensure()"), before);
    await clickVisible("[data-modal-action=home]");
  });

  await test("garden dan practice grows once on a partial-word timeout, never on idle timeout or abort", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='genin';});NindaApp.showScreen('S1');");
    await clickVisible("#S1 button#openGarden");
    await clickVisible("#gardenMount [data-garden-plant=asagao]");
    await clickVisible("#gardenPractice");
    await clickVisible("#menuModalMount [data-menu-card=word-jissen]");
    const growth = () => evaluate("SaveManager.ensure().garden.growth.asagao");
    const timeout = async () => {
      await evaluate("__advance(60000)");
      assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    };
    const firstKey = async () => {
      const prompt = await evaluate("InputEngine.preferredRomaji(document.getElementById('promptKana').textContent.replace(/\\s/g,''))");
      assert.ok(prompt.length > 1, `Expected a multi-key word: ${prompt}`);
      await keys(prompt[0]);
    };

    await timeout();
    assert.equal(await growth(), 0);
    assert.equal(await evaluate("document.querySelector('#resultModalMount .result-garden') === null"), true);
    await clickVisible("[data-modal-action=again]");
    await firstKey();
    const confirmed = await evaluate(`(() => {
      const original = window.confirm;
      let asked = false;
      window.confirm = () => { asked = true; return true; };
      try { __key('Escape'); return asked; } finally { window.confirm = original; }
    })()`);
    assert.equal(confirmed, true, "Escape should ask before aborting active practice");
    assert.equal(await evaluate("NindaApp.currentScreen()"), "S1");
    assert.equal(await growth(), 0);

    await clickVisible("#S1 button#openGarden");
    await clickVisible("#gardenPractice");
    await clickVisible("#menuModalMount [data-menu-card=word-jissen]");
    const before = await evaluate("SaveManager.ensure().totals");
    await firstKey();
    await timeout();
    const after = await evaluate("SaveManager.ensure().totals");
    assert.equal(after.correct, before.correct + 1);
    assert.equal(after.words, before.words);
    assert.equal(await growth(), 1);
    assert.ok(await evaluate("document.querySelector('#resultModalMount .result-garden')?.innerText.trim()"));
    await clickVisible("[data-modal-action=home]");
  });

  await test("theme switch updates inherited body text, not only explicit variable users", async () => {
    await fresh();
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate("SaveManager.setSetting('display','light');NindaApp.applyTheme();");
    const colors = await evaluate("({color:getComputedStyle(document.body).color,variable:getComputedStyle(document.body).getPropertyValue('--tsuki')})");
    assert.equal(colors.color, "rgb(42, 38, 34)", JSON.stringify(colors));
    await evaluate("SaveManager.setSetting('display','night');NindaApp.applyTheme();");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  });

  await test("only one next-item transition, guide follows, miss does not advance", async () => {
    await fresh();
    await evaluate(`NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',title:'連打テスト',items:['a','s','d','f'].map(text=>({text,kind:'in'})),guideLevel:3,mode:'training'});__key('a');__key('x');__key('y');`);
    await afterItem();
    assert.equal(await evaluate("document.getElementById('promptKana').textContent"), "s");
    assert.equal(await evaluate("document.querySelector('#guideMount .key.next').textContent.toLowerCase()"), "s");
    await keys("xx");
    assert.equal(await evaluate("document.getElementById('promptKana').textContent"), "s");
    assert.ok(await evaluate("!!document.querySelector('#guideMount .hand-guide svg')"));
    await keys("s"); await afterItem();
    assert.equal(await evaluate("document.getElementById('promptKana').textContent"), "d");
    assert.equal(await evaluate("document.querySelector('#guideMount .key.next').textContent.toLowerCase()"), "d");
    await screenshot("guide-1366.png");
  });

  await test("IME pauses and its dismissal key is swallowed", async () => {
    await evaluate("document.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));");
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), false);
    const before = await evaluate("SaveManager.ensure().totals.correct");
    await keys("d");
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), true);
    assert.equal(await evaluate("document.getElementById('promptKana').textContent"), "d");
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), before);
  });

  await test("checkpoint and unload persistence have no duplicate totals", async () => {
    await fresh();
    await evaluate(`NindaApp.showScreen('S2'); TrainingManager.startRunner({screen:'S2',stageId:'kyu9',items:[{text:'asdfghjkl',kind:'in'}],guideLevel:3,mode:'training'});__key('a');__key('s');__key('d');__advance(30000);`);
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), 3);
    await keys("f");
    await send("Page.reload"); await delay(150); await ready();
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), 4);
    assert.equal(await evaluate("SaveManager.ensure().totals.words"), 0);
  });

  await test("timed pools refill, deadline ends play, modal blocks background input", async () => {
    await fresh();
    await evaluate(`NindaApp.showScreen('S2');window.__timedPool=[{text:'as',kind:'in'}];TrainingManager.startRunner({screen:'S2',stageId:'jissen',items:__timedPool,guideLevel:1,mode:'jissen',seconds:60,onComplete:(summary,state)=>window.__result={summary,words:state.completedItems}});`);
    await keys("as"); await afterItem();
    assert.equal(await evaluate("TrainingManager.isActive()"), true);
    assert.equal(await evaluate("document.getElementById('promptKana').textContent"), "as");
    assert.equal(await evaluate("__timedPool.length"), 1);
    await keys("a"); await evaluate("__advance(60000)");
    assert.equal(await evaluate("__result.summary.kpm"), 3);
    assert.equal(await evaluate("__result.words"), 1);
    const before = await evaluate("SaveManager.ensure().totals.correct"); await keys("s");
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), before);
    assert.equal(await evaluate("__result.summary.correct"), 3);
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    await screenshot("result-1366.png");
  });

  await test("next goal and result controls fit at 1024x600", async () => {
    await send("Emulation.setDeviceMetricsOverride",{width:1024,height:600,deviceScaleFactor:1,mobile:false});
    await fresh();
    await evaluate("NindaApp.showScreen('S1')");
    const visible = selector => evaluate(`Array.from(document.querySelectorAll('${selector}')).every(el=>{
      const r=el.getBoundingClientRect();return r.height>0 && r.top>=0 && r.bottom<=600 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    })`);
    assert.ok(await evaluate("todayButton.textContent==='つぎの修行' && todayTarget.innerText.includes('れんしゅう')"));
    assert.ok(await visible("#todayButton,#todayTarget"));
    await clickVisible("#todayButton");
    assert.equal(await evaluate("NindaApp.currentScreen()"),"S2");
    await evaluate("TrainingManager.finish()");
    assert.ok(await evaluate("document.querySelector('.result-actions button') && !document.querySelector('.result-more').open"));
    assert.ok(await visible(".result-actions button"));
    assert.ok(await evaluate("document.querySelector('.result-done,.rw-hero') && document.querySelector('.result-coach')"));
    await clickVisible(".result-more summary");
    assert.ok(await evaluate("document.querySelector('.result-more').open"));
    assert.ok(await visible(".result-actions button"));
    await clickVisible("[data-modal-action=home]");
    await send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
  });

  await test("grade result has no speed DOM, Tab cycles and Esc returns home", async () => {
    await fresh();
    await evaluate(`NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',items:[{text:'a',kind:'in'}],guideLevel:3,mode:'training'});__key('a');`);
    await afterItem();
    assert.equal(await evaluate("!!document.querySelector('#resultModalMount .result-speed')"), false);
    assert.equal(await evaluate("/KPM/.test(document.getElementById('examStats').textContent+document.getElementById('trainingStats').textContent)"), false);
    await evaluate("document.querySelector('[data-modal-action=home]').focus();");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    assert.ok(await evaluate("document.activeElement.matches('.result-more summary')"));
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    assert.equal(await evaluate("document.activeElement.dataset.modalAction"), "again");
    await evaluate("__key('Escape')"); assert.equal(await evaluate("NindaApp.currentScreen()"), "S1");
  });

  await test("grade menu locks exams, supports keyboard navigation and has no speed metadata", async () => {
    await fresh(); await evaluate("NindaApp.showScreen('S1');NindaApp.openStageMenu('kyu9');");
    await delay(40);
    assert.equal(await evaluate("document.activeElement.dataset.menuCard"), "training-0");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=exam]').getAttribute('aria-disabled')"), "true");
    assert.equal(await evaluate("/KPM|打\\/分|びょう|秒/.test(document.getElementById('menuModalMount').textContent)"), false);
    await evaluate("__key('ArrowDown')"); assert.equal(await evaluate("document.activeElement.dataset.menuCard"), "review");
    await evaluate("document.querySelector('[data-menu-card=exam]').focus();__key('Enter');");
    assert.equal(await evaluate("NindaApp.currentScreen()"), "S1");
    await evaluate("__key('Escape');SaveManager.markPracticed('kyu9');NindaApp.openStageMenu('kyu9');");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=exam]').getAttribute('aria-disabled')"), "false");
    await evaluate("document.getElementById('menuOverlay').click();");
    assert.equal(await evaluate("document.getElementById('menuOverlay').hidden"), true);
  });

  await test("grade raw trials require exactly forty correct hits", async () => {
    await fresh(); await evaluate("SaveManager.markPracticed('kyu9');ExamManager.start('kyu9');");
    let hits = 0;
    for (let i = 0; i < 40 && await evaluate("TrainingManager.isActive()"); i += 1) {
      const text = await evaluate("document.getElementById('examPromptKana').textContent");
      hits += text.length; await keys(text); await afterItem();
    }
    assert.equal(hits, 40); assert.equal(await evaluate("SaveManager.ensure().totals.correct"), 40);
    assert.equal(await evaluate("SaveManager.ensure().clearedStages.includes('kyu9')"), true);
    assert.ok(await evaluate("document.querySelector('.rw-line').textContent.includes('もどりの術') && !!document.querySelector('.rw-perfect')"));
  });

  await test("dan retry restarts kata, logs actual stats, aborted transition cannot restart", async () => {
    await fresh("kyu1");
    await evaluate(`SaveManager.update(s=>{s.dan='genin';});SaveManager.markPracticed('genin'); DAN_WORDS.words=['あ']; DAN_SENTENCES.sentences=['あ。'];const exam=RANK_DATA.dans.find(x=>x.id==='chunin').exam;exam.kata.items=1;exam.jissen.seconds=60;exam.jissen.kpm=0;exam.shingan.items=1;ExamManager.startDanExam('chunin');__key('a');`);
    await waitForState("document.getElementById('examPhase').textContent.includes('実戦')");
    assert.ok(await evaluate("document.getElementById('examPhase').textContent.includes('実戦')"));
    await keys("a."); await afterItem(); await evaluate("__advance(60000)"); await waitForState("document.getElementById('examPhase').textContent.includes('心眼')");
    await keys("zzzzzza."); await afterItem();
    assert.equal(await evaluate("SaveManager.ensure().dan"), "genin");
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), 5);
    await evaluate("document.querySelector('[data-modal-action=again]').click();");
    assert.ok(await evaluate("document.getElementById('examPhase').textContent.includes('型')"));
    await keys("a"); await delay(200); await evaluate("TrainingManager.stop(true)"); await delay(1000);
    assert.equal(await evaluate("NindaApp.currentScreen()"), "S1"); assert.equal(await evaluate("TrainingManager.isActive()"), false);
  });

  await test("teacher grade exam passes without altering any progress", async () => {
    await fresh("kyu5");
    await evaluate(`SaveManager.markPracticed('kyu5');SaveManager.setSetting('teacherMode',true);window.__before=JSON.stringify(SaveManager.ensure());KYU5_WORDS.words=['あ'];ExamManager.start('kyu5');`);
    for (let i = 0; i < 12; i += 1) { await keys("a"); await afterItem(); }
    assert.equal(await evaluate("document.getElementById('resultModalTitle').textContent"), "合格！");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__before"), true);
    assert.equal(await evaluate("!!document.querySelector('#resultModalMount .result-speed')"), false);
  });

  await test("dan pupils can review grade one without entering a dan trial", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='jonin';});SaveManager.markPracticed('kyu1');ExamManager.start('kyu1');");
    assert.ok(await evaluate("document.getElementById('examPhase').textContent.includes('昇級')"));
    assert.equal(await evaluate("/KPM|のこり/.test(document.getElementById('examStats').textContent)"), false);
    assert.equal(await evaluate("document.getElementById('examGuideMount').innerHTML"), "");
    await evaluate("TrainingManager.stop(true)");
  });

  await test("literature menu unlocks by dan and preserves ruby/source in timed play", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='chunin';});NindaApp.openJissenMenu();");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=koten-jissen]').getAttribute('data-preview-locked')"), "true");
    await evaluate("NindaApp.closeMenuModal(false);SaveManager.update(s=>{s.dan='jonin';});NindaApp.openJissenMenu();");
    assert.notEqual(await evaluate("document.querySelector('[data-menu-card=koten-jissen]').getAttribute('aria-disabled')"), "true");
    await evaluate("NindaApp.closeMenuModal(false);ExamManager.startJissen('koten-jissen');");
    assert.ok(await evaluate("document.querySelectorAll('#promptKana ruby').length>0"));
    assert.ok(await evaluate("document.getElementById('promptFurigana').textContent.length>0"));
    assert.ok(await evaluate("document.getElementById('trainingStats').textContent.includes('120')"));
    await evaluate("__advance(120000)");
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    assert.equal(await evaluate("document.querySelectorAll('#resultModalMount .result-tier').length"), 0);
    await evaluate("TrainingManager.stop(true)");
  });

  await test("selection keeps frontier open; light/night layout and text contrasts", async () => {
    await fresh("kyu5"); await evaluate("NindaApp.showScreen('S1');document.querySelector('[data-stage-id=nyumon1]').click();NindaApp.closeMenuModal(false);");
    assert.equal(await evaluate("document.querySelector('[data-stage-id=kyu5]').disabled"), false);
    await evaluate("SaveManager.setSetting('teacherMode',true);NindaApp.showScreen('S1');SaveManager.setSetting('display','light');NindaApp.applyTheme();");
    const contrast = await evaluate(`(()=>{const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number),lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0),ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);return ['.map-node','.next-panel'].map(selector=>{const el=document.querySelector(selector),css=getComputedStyle(el);return{selector,ratio:ratio(rgb(css.color),rgb(css.backgroundColor)),foreground:css.color,background:css.backgroundColor};});})()`);
    for (const item of contrast) assert.ok(item.ratio >= 4.5, JSON.stringify(item));
    fs.writeFileSync(path.join(output, "contrast.json"), JSON.stringify(contrast, null, 2));
    await screenshot("home-light-1366.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
    assert.ok(await evaluate("document.querySelector('.next-panel').getBoundingClientRect().top < 300"));
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
    await screenshot("home-light-1024.png");
    await evaluate("SaveManager.setSetting('display','night');NindaApp.applyTheme();"); await screenshot("home-night-1024.png");
  });

  await test("semantic text palettes meet contrast requirements in both themes", async () => {
    const contrasts = await evaluate(`(()=>{
      const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number);
      const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
      const pairs=[['body','tsuki','yoru'],['muted','muted','yoru'],['surface','tsuki','surface'],['surface-muted','muted','surface'],['paper','sumi','paper'],['paper-muted','paper-muted','paper'],['washi-muted','paper-muted','washi'],['paper-link','paper-link','paper'],['action','action-text','action-bg'],['rank-kin','rank-kin-text','rank-kin-bg'],['rank-kin-meta','rank-kin-muted','rank-kin-bg'],['rank-hakkin','rank-hakkin-text','rank-hakkin-bg'],['rank-hakkin-meta','rank-hakkin-muted','rank-hakkin-bg'],['rank-gekko','rank-gekko-text','rank-gekko-bg'],['rank-gekko-meta','rank-gekko-muted','rank-gekko-bg']];
      const probe=document.createElement('span');probe.hidden=true;document.body.appendChild(probe);const result=[];
      for(const theme of ['night','light']){document.body.dataset.theme=theme;for(const [name,foreground,background] of pairs){probe.style.color='var(--'+foreground+')';probe.style.background='var(--'+background+')';const css=getComputedStyle(probe),colors=css.backgroundImage==='none'?[css.backgroundColor]:(css.backgroundImage.match(/rgba?\\([^)]+\\)/g)||[]);result.push({theme,name,foreground:css.color,background:css.backgroundImage==='none'?css.backgroundColor:css.backgroundImage,ratio:Math.min(...colors.map(color=>ratio(rgb(css.color),rgb(color))))});}}
      probe.remove();NindaApp.applyTheme();return result;
    })()`);
    for (const item of contrasts) assert.ok(item.ratio >= (item.name === "paper" ? 7 : 4.5), JSON.stringify(item));
    fs.writeFileSync(path.join(output, "palette-contrast.json"), JSON.stringify(contrasts, null, 2));
  });

  await test("backup preview is non-destructive and explicit restore succeeds", async () => {
    await fresh("kyu5"); await evaluate("NindaApp.showScreen('S6');window.__backup=SaveManager.exportBackup();window.__original=JSON.stringify(SaveManager.ensure());CollectionRenderer.previewBackup(__backup);");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__original"), true);
    assert.equal(await evaluate("document.activeElement.dataset.modalAction"), "cancel");
    await evaluate("document.querySelector('[data-modal-action=restore]').click();");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__original"), true);
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), true);
    assert.equal(await evaluate("document.getElementById('versionLabel').textContent.endsWith('v'+APP_VERSION)"), true);
    await screenshot("settings-1024.png");
  });

  await test("complete three-part exam grants dan and result achievements once", async () => {
    await fresh("kyu1");
    await evaluate(`SaveManager.update(s=>{s.dan='genin';});SaveManager.markPracticed('genin');
      DAN_WORDS.words=['あ']; DAN_SENTENCES.sentences=['あ。'];
      const target=RANK_DATA.dans.find(x=>x.id==='chunin').exam;
      target.kata.items=1;target.jissen.seconds=60;target.jissen.kpm=0;target.shingan.items=1;
      ExamManager.startDanExam('chunin');__key('a');`);
    await waitForState("document.getElementById('examPhase').textContent.includes('実戦')");
    await keys("a."); await afterItem(); await evaluate("__advance(60000)");
    await waitForState("document.getElementById('examPhase').textContent.includes('心眼')");
    await keys("a."); await waitForState("!document.getElementById('resultOverlay').hidden");
    assert.equal(await evaluate("SaveManager.ensure().dan"), "chunin");
    assert.equal(await evaluate("SaveManager.ensure().totals.correct"), 5);
    assert.equal(await evaluate("SaveManager.ensure().totals.words"), 3);
    for (const id of ["ippatsu", "kanzen", "seijaku", "kaigan"]) assert.equal(await evaluate(`SaveManager.ensure().nicknames.includes(${JSON.stringify(id)})`), true, id);
  });

  await test("banzuke score, Tier, collection, license and teacher no-write", async () => {
    await fresh("kyu1");
    await evaluate(`SaveManager.update(s=>{s.dan='genin';});MICHI_GENIN.items=[{kana:'あ'.repeat(140)}];ExamManager.startBanzukeCourse('michi-genin');`);
    await keys("a".repeat(100)); await evaluate("__advance(60000)");
    assert.equal(await evaluate("SaveManager.ensure().best.banzuke['michi-genin'].score"), 100);
    assert.equal(await evaluate("SaveManager.ensure().best.banzuke['michi-genin'].tier"), "月光");
    assert.equal(await evaluate("SaveManager.ensure().nicknames.includes('gekko')&&SaveManager.ensure().nicknames.includes('hyakuren')"), true);
    await evaluate("TrainingManager.stop(true);NindaApp.showScreen('S4');document.querySelector('[data-collection-tab=banzuke]').click();");
    assert.ok(await evaluate("document.getElementById('collectionMount').textContent.includes('月光にとうたつ')"));
    await evaluate("NindaApp.showScreen('S5');");
    assert.ok(await evaluate("document.getElementById('licenseMount').textContent.includes('月光')&&document.getElementById('printLicense').textContent.includes('月光')"));
    await evaluate("SaveManager.setSetting('teacherMode',true);window.__unchanged=JSON.stringify(SaveManager.ensure());ExamManager.startBanzukeCourse('michi-genin');");
    await keys("a".repeat(120)); await evaluate("__advance(60000)");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__unchanged"), true);
  });

  await test("combo restarts after miss, reduced-motion flight is disabled, grade rescue ends on correct hit", async () => {
    await fresh();
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate(`NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',items:[{text:'a'.repeat(40),kind:'in'}],guideLevel:0,mode:'training'});`);
    await keys("a".repeat(10)); await keys("x"); await keys("a".repeat(10));
    assert.equal(await evaluate("document.querySelectorAll('#comboFx .shuriken-hit').length"), 2);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.shuriken-hit')).animationName"), "none");
    await keys("xx"); assert.equal(await evaluate("!!document.querySelector('#guideMount .hand-guide')"), true);
    await keys("a"); assert.equal(await evaluate("document.getElementById('guideMount').innerHTML"), "");
    assert.equal(await evaluate("document.getElementById('romajiGuide').innerHTML"), "");
    await keys("xx"); await delay(3100); assert.equal(await evaluate("document.getElementById('guideMount').innerHTML"), "");
  });

  await test("long classical prompts keep current unit visible with ruby and source", async () => {
    await fresh("kyu1");
    await evaluate(`SaveManager.setSetting('teacherMode',true);const item=MICHI_KAGE.items.filter(x=>x.ruby).sort((a,b)=>b.kana.length-a.kana.length)[0];window.__long=item;NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'jissen',items:[{text:item.kana,kind:'sentence',display:item.display,ruby:item.ruby,source:item.source}],guideLevel:1,mode:'jissen',seconds:120});`);
    await keys(await evaluate("InputEngine.preferredRomaji(__long.kana).slice(0,50)"));
    assert.ok(await evaluate("document.querySelectorAll('#promptKana ruby').length>0"));
    assert.equal(await evaluate("document.getElementById('promptFurigana').textContent"), await evaluate("__long.source"));
    assert.equal(await evaluate(`(()=>{const box=document.getElementById('promptKana').getBoundingClientRect(),current=document.querySelector('#promptKana .current').getBoundingClientRect();return current.top>=box.top&&current.bottom<=box.bottom&&current.bottom<innerHeight;})()`), true);
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
    await screenshot("long-ruby-1024.png");
  });

  await test("license names saved mix records without confusing the dan trial", async () => {
    await fresh("kyu9");
    await evaluate(`SaveManager.update(s=>s.eventLog.push({type:"session_end",completed:true,stageId:"mix",id:"kyu9:mix:",ts:Date.now()}));
      NindaApp.showScreen("S5")`);
    assert.equal(await evaluate("document.querySelector('#licenseMount .growth-records tbody td:nth-child(2)').textContent"),"きょうのまぜ修行");
  });

  await test("mixed practice completes ten prompts without moving review dates or writing in teacher mode", async () => {
    await fresh("nyumon1");
    await evaluate(`SaveManager.update(s=>{s.learning.reviews.nyumon1={due:SaveManager.day(),step:1,last:"2025-01-01"};
      s.keyStats.f={attempts:10,misses:3,sumLatency:0,recent:[]};s.confusions["a>s"]=2;})`);
    const reviews = () => evaluate("SaveManager.ensure().learning.reviews");
    const before = await reviews();
    for (const teacher of [false,true]) {
      await evaluate(`SaveManager.setSetting("teacherMode",${teacher});LearningManager.open("today")`);
      const raw = () => evaluate("localStorage.getItem('nindaDoSaveV1')");
      const initial = await raw();
      assert.match(await evaluate("document.querySelector('[data-plan=mix]').textContent"),/きょうのまぜ修行.*ここを もういちど.*10問/);
      await clickVisible("[data-plan=mix]");
      for(let i=0;i<10;i++) {
        assert.ok(await evaluate("!!document.querySelector('#guideMount .hand-guide') && resultOverlay.hidden"));
        await keys(await evaluate("promptKana.textContent.trim().toLowerCase()"));
        await afterItem();
      }
      assert.match(await evaluate("resultModalMount.innerText"),/10問/);
      assert.doesNotMatch(await evaluate("trainingStats.innerText+resultModalMount.innerText"),/KPM|打\s*\/分/);
      assert.deepEqual(await reviews(),before);
      assert.deepEqual(await evaluate("SaveManager.ensure().practicedStages"),[]);
      if (teacher) assert.equal(await raw(),initial);
      else {
        assert.equal(await evaluate("SaveManager.ensure().eventLog.at(-1).purpose"),"mix");
        assert.equal(await evaluate("SaveManager.ensure().learning.counters.practice"),1);
        assert.equal(await evaluate("SaveManager.ensure().learning.counters.review"),0);
      }
      await clickVisible("[data-modal-action=notebook]");
    }
    await evaluate("SaveManager.setSetting('teacherMode',false);NindaApp.showScreen('S1')");
  });

  await test("notebook tabs, review planning, mini drills and mastery keep grades free of speed", async () => {
    await fresh("kyu4");
    await evaluate(`SaveManager.markPracticed('kyu5');SaveManager.update(s=>{s.keyStats.a={attempts:20,misses:1,sumLatency:1,recent:[]};s.confusions={'f>j':3};});LearningManager.open('today');`);
    assert.ok(await evaluate("document.querySelector('[data-plan=review]')!==null"));
    await evaluate("document.querySelector('[data-learning-tab=keys]').click();");
    assert.ok(await evaluate("document.querySelector('#masteryMount [data-key=a]').textContent.includes('95%')"));
    assert.equal(await evaluate("/KPM|スコア|びょう/.test(document.getElementById('learningMount').textContent)"), false);
    await screenshot("mastery-1024.png");
    await evaluate("document.querySelector('[data-learning-tab=mini]').click();");
    assert.equal(await evaluate("document.querySelector('[data-drill=musubi]').disabled"), false);
    assert.equal(await evaluate("document.querySelector('[data-drill=bunshin]').disabled"), true);
    await evaluate("document.querySelector('[data-drill=pair]').click();");
    assert.equal(await evaluate("document.getElementById('S2').hidden"), false);
    assert.equal(await evaluate("/KPM|スコア/.test(document.getElementById('trainingStats').textContent)"), false);
    const prompt = await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')");
    await keys(prompt); await afterItem();
    await evaluate("TrainingManager.checkpoint(true);TrainingManager.checkpoint(true);");
    assert.equal(await evaluate("SaveManager.ensure().unitStats[" + JSON.stringify(prompt[0]) + "].attempts"), prompt.split(prompt[0]).length - 1);
  });

  await test("lesson file preview rejects unreleased kana, import is explicit and completion cannot clear stages", async () => {
    await fresh("kyu5"); await evaluate("LearningManager.open('lessons');");
    const data = { format: "ninda-do-lesson", v: 1, title: "はなの巻", stageId: "kyu5", kind: "word", items: ["はな", "ねこ"], rights: "original-or-permitted" };
    const upload = async (lesson) => {
      await evaluate(`(()=>{const transfer=new DataTransfer();transfer.items.add(new File([${JSON.stringify(JSON.stringify(lesson))}],'lesson.json',{type:'application/json'}));const input=document.getElementById('lessonFile');input.files=transfer.files;input.dispatchEvent(new Event('change'));})()`);
      await delay(150);
    };
    await upload({ ...data, items: ["ゆき"] });
    assert.ok(await evaluate("document.getElementById('lessonMessage').textContent.includes('ならっていない')"));
    assert.equal(await evaluate("SaveManager.ensure().learning.lessonPack"), null);
    await upload(data);
    assert.equal(await evaluate("SaveManager.ensure().learning.lessonPack"), null);
    assert.equal(await evaluate("document.activeElement.id"), "lessonCancel");
    await evaluate("document.getElementById('lessonAccept').click();document.getElementById('lessonStart').click();");
    await keys("hana"); await afterItem(); await keys("neko"); await afterItem();
    assert.equal(await evaluate("SaveManager.ensure().learning.completedLessons.length"), 1);
    assert.deepEqual(await evaluate("SaveManager.ensure().clearedStages"), []);
    assert.deepEqual(await evaluate("SaveManager.ensure().practicedStages"), []);
    assert.equal(await evaluate("!!document.querySelector('.result-speed')"), false);
  });

  await test("courier moves visibly, waits without skipping, counts deliveries and saves weighted score", async () => {
    await fresh("kyu1");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
    await evaluate("DAN_WORDS.words=__danPool.slice();SaveManager.update(s=>{s.dan='genin';});NindaApp.openJissenMenu();");
    await evaluate("document.querySelector('[data-menu-card=courier]').click();");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=yama-bin]').getAttribute('data-preview-locked')"), "true");
    await evaluate("document.querySelector('[data-menu-card=sato-bin]').click();");
    await evaluate("document.querySelector('[data-menu-card=new]').click();");
    const before = await evaluate("document.getElementById('courierRunner').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.notEqual(await evaluate("document.getElementById('courierRunner').getAttribute('transform')"), before);
    const prompt = await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')");
    const correctKeys = await evaluate(`InputEngine.preferredRomaji(${JSON.stringify(prompt)})`);
    const wrong = correctKeys[0] === "z" ? "q" : "z";
    await keys(wrong + wrong); await evaluate("__advance(20000)");
    assert.equal(await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')"), prompt);
    assert.ok(await evaluate("document.getElementById('courierStatus').textContent.includes('まっています')"));
    await keys(correctKeys); await afterItem();
    assert.ok(await evaluate("document.getElementById('courierDelivered').textContent.endsWith('1')"));
    await screenshot("courier-night-1024.png");
    await evaluate("__advance(60000)");
    assert.equal(await evaluate("SaveManager.ensure().best.courier['sato-bin'].score"), Math.round(10 * correctKeys.length / (correctKeys.length + 2)));
    assert.equal(await evaluate("SaveManager.ensure().learning.counters.delivered"), 1);
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
  });

  await test("courier teacher demos and both motion settings never change child progress", async () => {
    await fresh("kyu1");
    await evaluate("DAN_WORDS.words=__danPool.slice();SaveManager.setSetting('teacherMode',true);SaveManager.setSetting('reduceMotion',true);NindaApp.applyTheme();window.__teacherBefore=JSON.stringify(SaveManager.ensure());NinjaGameManager.start('tsuki-bin');");
    const position = await evaluate("document.getElementById('courierRunner').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.equal(await evaluate("document.getElementById('courierRunner').getAttribute('transform')"), position);
    await keys(await evaluate("InputEngine.preferredRomaji(document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,''))")); await afterItem();
    await evaluate("__advance(90000)");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__teacherBefore"), true);
    await evaluate("TrainingManager.stop(false);SaveManager.setSetting('reduceMotion',false);NindaApp.applyTheme();");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate("NinjaGameManager.start('sato-bin');");
    const systemPosition = await evaluate("document.getElementById('courierRunner').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.equal(await evaluate("document.getElementById('courierRunner').getAttribute('transform')"), systemPosition);
    await evaluate("TrainingManager.stop(false);TrainingManager.start('kyu5',1);");
    assert.equal(await evaluate("document.getElementById('courierMount').innerHTML"), "");
    assert.equal(await evaluate("/KPM|荷物点/.test(document.getElementById('trainingStats').textContent)"), false);
  });

  await test("seeded routes unlock accurate shortcuts, preserve them after mistakes and replay only the previous self", async () => {
    await fresh("kyu1");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
    await evaluate("DAN_WORDS.words=__danPool.slice();SaveManager.update(s=>{s.dan='genin';});NinjaGameManager.start('sato-bin',{seed:123456});window.__firstCourierPrompt=document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'');");
    const routes = new Set();
    for (let i = 0; i < 6; i += 1) {
      routes.add(await evaluate("document.getElementById('courierMount').dataset.route"));
      await evaluate("__advance(800)");
      await keys(await evaluate("InputEngine.preferredRomaji(document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,''))"));
      await afterItem();
    }
    assert.deepEqual([...routes].sort(), ["bamboo", "bridge", "garden", "roof"]);
    assert.equal(await evaluate("document.getElementById('courierMount').dataset.shortcut"), "true");
    const prompt = await evaluate("InputEngine.preferredRomaji(document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,''))");
    await keys(prompt[0] === "z" ? "q" : "z");
    assert.equal(await evaluate("document.getElementById('courierMount').dataset.shortcut"), "true");
    await screenshot("courier-garden-unlocked.png");
    await evaluate("TrainingManager.setPaused(true);__advance(20000);TrainingManager.setPaused(false);__advance(60000);");
    const replay = await evaluate("SaveManager.ensure().game.replays['sato-bin']");
    assert.equal(replay.seed, 123456); assert.equal(replay.times.length, 6); assert.equal(replay.times[5], 4800);
    assert.equal(await evaluate("document.querySelector('.result-challenge input').value"), await evaluate("NinjaGameManager.exportChallenge('sato-bin',123456)"));
    await screenshot("courier-route-result.png");
    assert.equal(await evaluate("document.querySelector('.result-dialog').scrollHeight<=document.querySelector('.result-dialog').clientHeight+1"), true,
      JSON.stringify(await evaluate("({height:document.querySelector('.result-dialog').clientHeight,content:document.querySelector('.result-dialog').scrollHeight})")));
    await evaluate("__advance(800);document.querySelector('.result-challenge input').focus();");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    assert.equal(await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')===__firstCourierPrompt"), true);
    assert.equal(await evaluate("document.getElementById('courierGhost').hasAttribute('hidden')"), false);
    const before = await evaluate("document.getElementById('courierGhost').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.notEqual(await evaluate("document.getElementById('courierGhost').getAttribute('transform')"), before);
    assert.equal(await evaluate("document.getElementById('courierGhostCount').textContent.endsWith('1')"), true);
    await screenshot("courier-self-ghost.png");
    await evaluate("TrainingManager.stop(false);NinjaGameManager.openRunMenu('sato-bin');");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=ghost]').getAttribute('aria-disabled')"), "false");
  });

  const lanternText = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).innerText.trim()`);
  const courierWord = () => evaluate("InputEngine.preferredRomaji(document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,''))");
  const deliverWord = async () => { await keys(await courierWord()); await afterItem(); };
  const menuCard = id => clickVisible(`#menuModalMount [data-menu-card="${id}"]`);
  async function openLantern(course) {
    await clickVisible("#S1 #jissenButton");
    await menuCard("courier");
    await menuCard(course);
    assert.match(await lanternText('[data-menu-card="lantern"]'), /灯つなぎ便/);
    await menuCard("lantern");
    assert.equal(await evaluate("document.querySelectorAll('#courierLantern .lantern-icon').length"), 3);
  }

  await test("lantern courier charges cumulative clean deliveries, enforces active deadlines and retries the same route", async () => {
    await fresh("kyu1");
    await evaluate("DAN_WORDS.words=__danPool.slice();SaveManager.update(s=>{s.dan='genin';});NinjaGameManager.start('sato-bin',{seed:42});__advance(1000);");
    await deliverWord();
    await evaluate("__advance(60000)");
    const standard = () => evaluate("({best:SaveManager.ensure().best.courier,replays:SaveManager.ensure().game.replays,code:NinjaGameManager.exportChallenge('sato-bin',42)})");
    const original = await standard();
    assert.ok(original.best["sato-bin"].score > 0);
    assert.deepEqual(original.replays["sato-bin"].times, [1000]);
    await clickVisible("[data-modal-action=home]");
    await openLantern("sato-bin");
    const hud = () => evaluate(`({
      deliveries:Number(document.querySelector('#courierDelivered').innerText.match(/\\d+/)[0]),
      lit:document.querySelectorAll('#courierLantern .lantern-icon.is-lit').length,
      seconds:Number(document.querySelector('#trainingStats').innerText.match(/残り:(\\d+)秒/)[1])
    })`);
    const checkHud = async (deliveries, lit, seconds) => assert.deepEqual(await hud(), { deliveries, lit, seconds });
    const target = () => lanternText("#courierLantern .lantern-target");
    const charge = () => lanternText("#courierLantern .lantern-progress");
    const first = await courierWord();
    await checkHud(0, 0, 30);
    assert.match(await target(), /1本/);
    await deliverWord();
    await checkHud(1, 0, 30);
    const half = await charge();
    assert.match(half, /あと1本/);
    const second = await courierWord();
    await keys(second.slice(0, -1));
    const typed = () => lanternText("#S2 .typed");
    const prefix = await typed();
    await keys(second.endsWith("q") ? "z" : "q");
    assert.equal(await typed(), prefix);
    assert.equal(await courierWord(), second);
    await checkHud(1, 0, 30);
    await keys(second.slice(-1)); await afterItem();
    await checkHud(2, 0, 30);
    assert.equal(await charge(), half, "A dirty delivery must preserve the previous clean word");

    const third = await courierWord();
    await keys(third.slice(0, -1));
    await evaluate("document.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));__advance(60000);");
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), false);
    await keys(third.slice(-1));
    assert.equal(await evaluate("document.getElementById('imeOverlay').hidden"), true);
    await checkHud(2, 0, 30);
    await evaluate("__advance(29999)");
    await checkHud(2, 0, 1);
    // Cross the original deadline during the transition, before another prompt can appear.
    await evaluate(`__key(${JSON.stringify(third.slice(-1))});__clock+=1;`);
    await afterItem();
    await evaluate("__advance(1000)");
    await checkHud(3, 1, 3);
    for (const [count, lights, seconds] of [[4,1,3], [5,2,7], [6,2,7], [7,3,11], [8,3,11], [9,3,11]]) {
      await deliverWord();
      await checkHud(count, lights, seconds);
    }
    await screenshot("courier-lantern-lit.png");
    await evaluate("__advance(10999)");
    await checkHud(9, 3, 1);
    await evaluate("__advance(100)");
    const primary = () => lanternText("#resultModalMount .result-main-stat strong");
    const detail = () => lanternText("#resultModalMount .result-game-detail");
    await clickVisible(".result-more summary");
    assert.equal(await primary(), "9本");
    assert.match(await detail(), /つぎ[^。]*10本/);
    assert.equal(await lanternText("[data-modal-action=again]"), "同じ道でもう一便");
    await clickVisible(".result-more summary");
    await screenshot("courier-lantern-result.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 768, deviceScaleFactor: 1, mobile: false });
    await evaluate("SaveManager.setSetting('display','light');NindaApp.applyTheme();");
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.result-dialog').scrollHeight <= document.querySelector('.result-dialog').clientHeight + 1"), true);
    assert.equal(await evaluate("document.activeElement.dataset.modalAction"), "again");
    await evaluate("__advance(799);__key('Enter')");
    assert.ok(await evaluate("!resultOverlay.hidden"));
    await evaluate("__advance(1);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true}))");
    assert.ok(await evaluate("!resultOverlay.hidden"));
    await evaluate("__key('Enter')");
    await checkHud(0, 0, 30);
    assert.equal(await evaluate("document.querySelector('#promptKana').getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth"), true);
    await screenshot("courier-lantern-light-1024.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await evaluate("SaveManager.setSetting('display','night');NindaApp.applyTheme();");
    assert.match(await target(), /10本/);
    assert.equal(await courierWord(), first);
    await deliverWord();
    assert.equal(await courierWord(), second);
    await keys(second.slice(0, -1));
    // At exactly 30s the last key cannot earn a rescue bonus, even before the next timer tick.
    await evaluate(`__clock+=30000;__key(${JSON.stringify(second.slice(-1))});`);
    await clickVisible(".result-more summary");
    assert.equal(await primary(), "1本");
    assert.match(await detail(), /つぎ[^。]*10本/);
    assert.equal(await evaluate("SaveManager.ensure().best.lanternCourier['sato-bin']"), 9);
    assert.deepEqual(await standard(), original);
    await clickVisible("[data-modal-action=home]");
  });

  await test("courier expiry consumes Enter and records the accepted final-key timestamp", async () => {
    await fresh("kyu1");
    await evaluate("DAN_WORDS.words=__danPool.slice();SaveManager.update(s=>{s.dan='genin';});NinjaGameManager.start('sato-bin',{seed:42});");
    const word = await courierWord();
    await keys(word.slice(0, -1));
    await evaluate("__advance(59999)");
    // Make the synchronous guide repaint cross the deadline after the last key was accepted.
    assert.equal(await evaluate(`(()=>{const get=document.getElementById;let advanced=false;
      document.getElementById=function(id){if(id==='trainingStats' && !advanced){__clock+=4;advanced=true;}return get.call(this,id);};
      try{__key(${JSON.stringify(word.slice(-1))});}finally{document.getElementById=get;}return advanced;})()`), true);
    await evaluate("__advance(200)");
    assert.deepEqual(await evaluate("SaveManager.ensure().game.replays['sato-bin'].times"), [59999]);
    await clickVisible("[data-modal-action=home]");
    await evaluate("NinjaGameManager.start('sato-bin',{variant:'lantern',seed:42});__advance(30000);");
    await clickVisible("[data-modal-action=again]");
    await evaluate("__clock+=30000;__key('Enter');");
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    await clickVisible(".result-more summary");
    assert.equal(await lanternText("#resultModalMount .result-main-stat strong"), "0本");
    await clickVisible("[data-modal-action=home]");
    assert.equal(await lanternText("#trainingStats"), "");
  });

  await test("lantern courier respects kyu and dan gates, separates course bests and never saves teacher progress", async () => {
    await fresh("kyu5");
    await evaluate("DAN_WORDS.words=__danPool.slice();NindaApp.showScreen('S1');");
    assert.equal(await evaluate("document.getElementById('jissenButton').hidden"), true);
    await evaluate("NinjaGameManager.openRunMenu('sato-bin');NinjaGameManager.start('sato-bin',{variant:'lantern',seed:7});");
    assert.equal(await evaluate("TrainingManager.isActive() || !document.getElementById('menuOverlay').hidden"), false);
    const bests = {};
    for (const [dan, course, count, locked] of [["genin","sato-bin",1,"yama-bin"], ["chunin","yama-bin",2,"tsuki-bin"], ["jonin","tsuki-bin",3,null]]) {
      await evaluate(`SaveManager.update(s=>{s.dan=${JSON.stringify(dan)};});NindaApp.showScreen('S1');`);
      if (locked) {
        await clickVisible("#S1 #jissenButton");
        await menuCard("courier");
        assert.equal(await evaluate(`document.querySelector('[data-menu-card="${locked}"]').getAttribute('data-preview-locked')`), "true");
        await evaluate(`NindaApp.closeMenuModal(false);NinjaGameManager.start('${locked}',{variant:'lantern'});`);
        assert.equal(await evaluate("TrainingManager.isActive()"), false);
      }
      await openLantern(course);
      assert.match(await lanternText(".lantern-target"), /1本/);
      for (let i = 0; i < count; i++) await deliverWord();
      await evaluate("__advance(42000)");
      bests[course] = count;
      assert.deepEqual(await evaluate("SaveManager.ensure().best.lanternCourier"), bests);
      await clickVisible("[data-modal-action=home]");
    }
    await fresh("kyu5");
    await evaluate("SaveManager.setSetting('teacherMode',true);NindaApp.showScreen('S1');");
    const before = await evaluate("SaveManager.ensure()");
    await openLantern("tsuki-bin");
    await deliverWord(); await deliverWord();
    await evaluate("__advance(34000)");
    await clickVisible(".result-more summary");
    assert.equal(await lanternText("#resultModalMount .result-main-stat strong"), "2本");
    await clickVisible("[data-modal-action=home]");
    assert.deepEqual(await evaluate("SaveManager.ensure()"), before);
  });

  await test("shared lesson codes work by keyboard, reject corruption and respect dan locks", async () => {
    await fresh("kyu5"); await evaluate("LearningManager.open('shared');");
    assert.equal(await evaluate("document.querySelector('#learningMount input')===null"), true);
    assert.equal(await evaluate("/KPM|びょう|スコア/.test(document.getElementById('learningMount').textContent)"), false);
    await evaluate("SaveManager.update(s=>{s.dan='genin';});LearningManager.open('shared');document.getElementById('sharedSeed').value='42';document.getElementById('sharedCreateForm').requestSubmit();");
    const code = await evaluate("document.getElementById('sharedOutput').value");
    assert.equal(code, await evaluate("NinjaGameManager.exportChallenge('sato-bin',42)"));
    await evaluate("document.getElementById('sharedSelect').click();");
    assert.equal(await evaluate("document.getElementById('sharedOutput').selectionEnd"), code.length);
    await delay(40); await evaluate("document.getElementById('sharedInput').focus();");
    assert.equal(await evaluate("document.activeElement.id"), "sharedInput");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    assert.ok(await evaluate("document.getElementById('sharedStart')!==null"));
    await screenshot("shared-code-genin.png");
    await evaluate("document.getElementById('sharedInput').value=NinjaGameManager.exportChallenge('tsuki-bin',42);document.getElementById('sharedImportForm').requestSubmit();");
    assert.equal(await evaluate("document.getElementById('sharedStart').disabled"), true);
    await evaluate("document.getElementById('sharedInput').value+='A';document.getElementById('sharedImportForm').requestSubmit();");
    assert.equal(await evaluate("document.getElementById('sharedStart')===null"), true);
    assert.ok(await evaluate("document.getElementById('sharedMessage').textContent.length>0"));
    await evaluate(`document.getElementById('sharedInput').value=${JSON.stringify(code)};document.getElementById('sharedImportForm').requestSubmit();document.getElementById('sharedStart').click();`);
    const prompt = await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')");
    await evaluate("TrainingManager.stop(false);NinjaGameManager.start('sato-bin',{seed:42});");
    assert.equal(await evaluate("document.querySelector('#promptKana .prompt-progress').textContent.replace(/\\s/g,'')"), prompt);
  });

  await test("wardrobe rewards equip visibly, survive reload and teacher previews never write progress", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.addSessionSummary('kyu1',{mode:'training',correct:100,miss:0,maxCombo:100,keyStats:{},unitStats:{},confusions:{}},1,{event:{completed:true,mode:'training',stageId:'kyu1',purpose:'practice',correct:100,miss:0,acc:1,maxCombo:100}});LearningManager.open('wardrobe');document.querySelector('[data-outfit=head-moon]').click();document.querySelector('[data-outfit=belt-wave]').click();");
    assert.equal(await evaluate("SaveManager.ensure().game.equipped.head"), "head-moon");
    assert.equal(await evaluate("document.querySelector('.wardrobe-preview .courier-avatar').dataset.head"), "head-moon");
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.wardrobe-preview .avatar-moon')).display"), "inline");
    await screenshot("wardrobe-earned.png");
    await send("Page.reload"); await delay(100); await ready();
    assert.equal(await evaluate("SaveManager.ensure().game.equipped.head"), "head-moon");
    await evaluate("SaveManager.setSetting('teacherMode',true);window.__outfitBefore=JSON.stringify(SaveManager.ensure());LearningManager.open('wardrobe');document.querySelector('[data-outfit=bag-moon]').click();NinjaGameManager.start('sato-bin',{seed:99});");
    assert.equal(await evaluate("document.querySelector('#courierRunner .courier-avatar').dataset.bag"), "bag-moon");
    await evaluate("__advance(60000)");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__outfitBefore"), true);
    await evaluate("TrainingManager.stop(false);SaveManager.setSetting('teacherMode',false);LearningManager.open('wardrobe');");
    assert.equal(await evaluate("document.querySelector('[data-outfit=bag-moon]').disabled"), true);
    assert.equal(await evaluate("SaveManager.ensure().game.equipped.bag"), "bag-plain");
  });

  await test("coach result links directly to an introduced mini drill without speed DOM", async () => {
    await fresh("kyu4");
    await evaluate("NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu4',items:[{text:'さんぽ',kind:'word'}],guideLevel:1,mode:'training'});");
    await keys("sa"); await keys("aa"); await keys("npo"); await waitForState("!!document.querySelector('.result-coach')");
    assert.ok(await evaluate("document.querySelector('.result-coach').textContent.includes('んのあと')"));
    assert.equal(await evaluate("document.querySelector('.result-speed')===null"), true);
    assert.equal(await evaluate("document.querySelector('.result-challenge')===null"), true);
    await screenshot("coach-grade-result.png");
    await evaluate("document.querySelector('[data-modal-action=coach]').click();");
    assert.ok(await evaluate("document.getElementById('trainingTitle').textContent.includes('んの小修行')"));
    assert.equal(await evaluate("/KPM|スコア|残り/.test(document.getElementById('trainingStats').textContent)"), false);
  });

  await test("teacher coaching follows the current key pair, not a larger historical confusion", async () => {
    await fresh("kyu9");
    await evaluate("SaveManager.update(s=>{s.confusions['a>s']=100;});SaveManager.setSetting('teacherMode',true);window.__pairBefore=JSON.stringify(SaveManager.ensure());NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',items:[{text:'fj',kind:'in'}],guideLevel:3,mode:'training'});");
    await keys("jj"); await keys("fj"); await waitForState("!!document.querySelector('.result-coach')");
    assert.ok(await evaluate("document.querySelector('.result-coach').textContent.includes('fとj')"));
    await evaluate("document.querySelector('[data-modal-action=coach]').click();");
    assert.ok(await evaluate("/^[fj]+$/.test(document.querySelector('#promptKana .prompt-progress').textContent)"));
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__pairBefore"), true);
    await evaluate("TrainingManager.stop(false);");
  });

  await test("new views and ghost motion controls fit both sizes and themes with large text", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.setSetting('teacherMode',true);SaveManager.setSetting('textSize','large');SaveManager.setSetting('lineSpacing','wide');");
    for (const width of [1366, 1024]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 768, deviceScaleFactor: 1, mobile: false });
      for (const theme of ["night", "light"]) {
        await evaluate(`SaveManager.setSetting('display',${JSON.stringify(theme)});NindaApp.applyTheme();LearningManager.open('wardrobe');`);
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        await screenshot(`wardrobe-${theme}-${width}.png`);
        await evaluate("LearningManager.open('shared');document.getElementById('sharedCreateForm').requestSubmit();document.getElementById('sharedImportForm').requestSubmit();");
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        await screenshot(`shared-${theme}-${width}.png`);
        await evaluate("NinjaGameManager.start('sato-bin',{seed:42});");
        assert.equal(await evaluate("document.querySelector('#promptKana .current').getBoundingClientRect().bottom<innerHeight"), true);
        await screenshot(`routes-${theme}-${width}.png`);
        await evaluate("TrainingManager.stop(false);");
      }
    }
    await evaluate("SaveManager.setSetting('teacherMode',false);SaveManager.update(s=>{s.dan='genin';});SaveManager.saveCourierReplay('sato-bin',{v:1,seed:42,signature:NinjaGameManager.signature(GAME_DATA.courses[0]),times:[1000],score:10});SaveManager.setSetting('reduceMotion',true);NindaApp.applyTheme();NinjaGameManager.start('sato-bin',{seed:42});");
    const before = await evaluate("document.getElementById('courierGhost').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.equal(await evaluate("document.getElementById('courierGhost').getAttribute('transform')"), before);
    await evaluate("TrainingManager.stop(false);SaveManager.setSetting('reduceMotion',false);NindaApp.applyTheme();");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate("NinjaGameManager.start('sato-bin',{seed:42});");
    const system = await evaluate("document.getElementById('courierGhost').getAttribute('transform')");
    await evaluate("__advance(1000)");
    assert.equal(await evaluate("document.getElementById('courierGhost').getAttribute('transform')"), system);
    await evaluate("TrainingManager.stop(false);");
  });

  await test("reading notebook uses unchanged ruby/source; large text and themes fit both target widths", async () => {
    await fresh("kyu1");
    await evaluate(`SaveManager.setSetting('teacherMode',true);SaveManager.setSetting('textSize','large');SaveManager.setSetting('lineSpacing','wide');SaveManager.setSetting('fingerSymbols',true);LearningManager.open('reading');`);
    assert.equal(await evaluate("document.querySelectorAll('.reading-entry').length"), 59);
    assert.ok(await evaluate("document.querySelector('.reading-entry ruby')!==null"));
    for (const width of [1366, 1024]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 768, deviceScaleFactor: 1, mobile: false });
      for (const theme of ["night", "light"]) {
        await evaluate(`SaveManager.setSetting('display',${JSON.stringify(theme)});NindaApp.applyTheme();NinjaGameManager.start('sato-bin');`);
        const colors = await evaluate("({body:getComputedStyle(document.body).color,variable:getComputedStyle(document.body).getPropertyValue('--tsuki'),header:getComputedStyle(document.getElementById('trainingTitle')).color,hud:getComputedStyle(document.getElementById('courierScore')).color,theme:document.body.dataset.theme,style:document.body.getAttribute('style')})");
        assert.equal(colors.header, theme === "light" ? "rgb(42, 38, 34)" : "rgb(236, 231, 216)", JSON.stringify(colors));
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        assert.ok(await evaluate("document.getElementById('courierMount').getBoundingClientRect().height>150"));
        assert.equal(await evaluate("document.querySelector('#promptKana .current').getBoundingClientRect().bottom<innerHeight"), true);
        await screenshot(`courier-${theme}-large-${width}.png`);
        await evaluate("TrainingManager.stop(false);LearningManager.open('keys');");
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        assert.ok(await evaluate("document.querySelector('#masteryMount .finger-symbol')!==null"));
      }
    }
    await evaluate("LearningManager.open('missions');"); await screenshot("missions-light-1024.png");
  });

  await test("advanced library is rank-gated, browsable by course and author, and excludes unaudited works", async () => {
    await fresh("kyu1");
    await evaluate("LearningManager.open('literature');");
    assert.equal(await evaluate("document.querySelector('.library-courses')===null"), true);
    assert.equal(await evaluate("/KPM|タイムアタック|スコア/.test(document.getElementById('learningMount').textContent)"), false);
    await evaluate("SaveManager.update(s=>{s.dan='chunin';});NindaApp.openJissenMenu();");
    assert.equal(await evaluate("document.querySelector('[data-menu-card=literature]').getAttribute('data-preview-locked')"), "true");
    await evaluate("document.querySelector('[data-menu-card=literature]').click();");
    assert.equal(await evaluate("document.getElementById('menuOverlay').hidden"), false);
    await evaluate("SaveManager.update(s=>{s.dan='jonin';});NindaApp.openJissenMenu();document.querySelector('[data-menu-card=literature]').click();");
    assert.equal(await evaluate("document.getElementById('menuOverlay').hidden"), true);
    assert.equal(await evaluate("document.querySelectorAll('[data-literature-course]').length"), 4);
    assert.equal(await evaluate("document.querySelectorAll('[data-literature-work]').length"), 7);
    await evaluate("document.querySelector('[data-literature-course=modern]').click();document.getElementById('literatureAuthor').value='夏目漱石';document.getElementById('literatureAuthor').dispatchEvent(new Event('change'));");
    assert.equal(await evaluate("document.querySelectorAll('[data-literature-work]').length"), 2);
    assert.equal(await evaluate("document.activeElement.id"), "literatureAuthor");
    await evaluate("document.querySelector('[data-literature-work=neko]').click();");
    assert.equal(await evaluate("document.activeElement.dataset.menuCard"), "literature-read");
    await evaluate("__key('ArrowDown');");
    assert.equal(await evaluate("document.activeElement.dataset.menuCard"), "literature-timed");
    await evaluate("__key('Escape');SaveManager.setSetting('teacherMode',true);window.__hiddenWork=LITERATURE_DATA.works.find(w=>w.id==='misuzu-kotori');__hiddenWork.audit='pending';LiteratureManager.open('poetry');LiteratureManager.startWork('misuzu-kotori');");
    assert.equal(await evaluate("TrainingManager.isActive()"), false);
    assert.equal(await evaluate("document.querySelectorAll('[data-literature-work]').length"), 3);
    assert.equal(await evaluate("document.querySelector('[data-literature-work=misuzu-kotori]')===null"), true);
    await evaluate("__hiddenWork.audit='approved';");
  });

  await test("untimed literature finishes the included excerpt, records books, and preserves kana judgement", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='jonin';});LiteratureManager.open('modern');LiteratureManager.chooseWork('neko');");
    await waitForState("document.activeElement.dataset.menuCard==='literature-read'");
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    assert.equal(await evaluate("TrainingManager.isActive()"), true);
    assert.equal(await evaluate("/KPM|残り|スコア/.test(document.getElementById('trainingStats').textContent)"), false);
    assert.ok(await evaluate("document.querySelector('#promptKana ruby rt').textContent==='わがはい'"));
    const current = await evaluate("document.querySelector('#promptKana .current').textContent");
    await keys("q"); assert.equal(await evaluate("document.querySelector('#promptKana .current').textContent"), current);
    const input = await evaluate("InputEngine.preferredRomaji(LiteratureManager.buildItems('neko')[0].text)");
    await keys(input); await afterItem();
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    assert.equal(await evaluate("document.querySelector('.result-speed')===null"), true);
    assert.equal(await evaluate("document.querySelector('.result-coach')===null"), true);
    assert.ok(await evaluate("document.querySelector('.result-game-detail').textContent.includes('冒頭の抜粋')"));
    assert.equal(await evaluate("SaveManager.ensure().learning.books.neko.accuracy"), input.length / (input.length + 1));
    assert.ok(await evaluate("SaveManager.ensure().learning.readings.includes(LiteratureManager.buildItems('neko')[0].text)"));
    const record = await evaluate("SaveManager.ensure().learning.books.neko");
    await screenshot("literature-result.png");
    await evaluate("document.querySelector('[data-modal-action=library]').click();");
    assert.equal(await evaluate("document.getElementById('S7').hidden"), false);
    assert.ok(await evaluate("document.querySelector('[data-literature-work=neko]').textContent.includes('うちきった')"));
    await send("Page.reload"); await delay(150); await ready();
    assert.deepEqual(await evaluate("SaveManager.ensure().learning.books.neko"), record);
    await evaluate("LearningManager.open('reading');");
    assert.ok(await evaluate("document.querySelector('.reading-books').textContent.includes('吾輩は猫である')"));
    await evaluate("LiteratureManager.startWork('botchan');__key('o');TrainingManager.stop(false);");
    assert.equal(await evaluate("SaveManager.ensure().learning.books.botchan===undefined"), true);
  });

  await test("timed literature uses course duration without Tier or book completion and teacher play is read-only", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='jonin';});LiteratureManager.startTimed('modern','neko');");
    assert.ok(await evaluate("document.getElementById('trainingStats').textContent.includes('残り:90秒')"));
    const input = await evaluate("InputEngine.preferredRomaji(LiteratureManager.buildItems('neko')[0].text)");
    await keys(input); await afterItem();
    assert.equal(await evaluate("TrainingManager.isActive()"), true);
    await evaluate("__advance(89900);"); assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), true);
    await evaluate("__advance(100);");
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    assert.equal(await evaluate("document.querySelector('.result-speed').textContent.includes('KPM')"), true);
    assert.equal(await evaluate("/Tier|スコア/.test(document.querySelector('.result-speed').textContent)"), false);
    assert.equal(await evaluate("SaveManager.ensure().learning.books.neko===undefined"), true);
    await evaluate("TrainingManager.stop(false);SaveManager.setSetting('teacherMode',true);window.__literatureBefore=JSON.stringify(SaveManager.ensure());LiteratureManager.startWork('furuike');");
    await keys(await evaluate("InputEngine.preferredRomaji(LiteratureManager.buildItems('furuike')[0].text)")); await afterItem();
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__literatureBefore"), true);
    assert.ok(await evaluate("document.getElementById('resultModalMount').textContent.includes('記録はのこりません')"));
    await evaluate("LiteratureManager.startTimed('classic');__key('q');__advance(120000);");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__literatureBefore"), true);
    await evaluate("TrainingManager.stop(false);");
  });

  await test("published poem preserves ordered lines, ruby and attribution in a read-only teacher demo", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.setSetting('teacherMode',true);window.__poemBefore=JSON.stringify(SaveManager.ensure());window.__poem=LITERATURE_DATA.works.find(w=>w.id==='misuzu-kotori');LiteratureManager.startWork(__poem.id);");
    assert.equal(await evaluate("document.querySelectorAll('#promptKana .prompt-progress br').length"), 1);
    assert.equal(await evaluate("document.querySelectorAll('#promptKana .prompt-kanji br').length"), 1);
    assert.ok(await evaluate("document.querySelector('#promptKana rt').textContent==='わたし'"));
    assert.ok(await evaluate("document.getElementById('promptFurigana').textContent.includes('金子みすゞ')"));
    await screenshot("literature-poem.png");
    for (let index = 0; index < 5; index += 1) {
      assert.equal(await evaluate("document.querySelector('#promptKana .prompt-progress').textContent"), await evaluate(`__poem.passages[${index}].kana`));
      assert.ok(await evaluate(`document.getElementById('progressMount').textContent.includes('${index + 1} / 5')`));
      await keys(await evaluate(`InputEngine.preferredRomaji(__poem.passages[${index}].kana)`)); await afterItem();
    }
    assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__poemBefore"), true);
    await evaluate("TrainingManager.stop(false);");
    assert.equal(await evaluate("LiteratureManager.buildItems('misuzu-kotori').length"), 5);
  });

  await test("newly adopted works complete in normal mode, preserve poem refrains and persist through backup and reload", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='jonin';});SaveManager.setSetting('kanjiDisplay',false);LiteratureManager.startWork('misuzu-fushigi');");
    assert.equal(await evaluate("document.querySelector('#promptKana .prompt-kanji')===null"), true);
    assert.ok(await evaluate("document.getElementById('promptFurigana').textContent.includes('金子みすゞ')"));
    await evaluate("TrainingManager.stop(false);SaveManager.setSetting('kanjiDisplay',true);");
    for (const [id, count] of [["misuzu-kotori", 5], ["misuzu-hoshi", 6], ["misuzu-fushigi", 4], ["tebukuro", 5], ["chumon-jo", 4]]) {
      await evaluate(`LiteratureManager.startWork(${JSON.stringify(id)});`);
      assert.equal(await evaluate(`LiteratureManager.buildItems(${JSON.stringify(id)}).length`), count);
      assert.equal(await evaluate("/KPM|残り|スコア/.test(document.getElementById('trainingStats').textContent)"), false);
      for (let index = 0; index < count; index += 1) {
        const item = await evaluate(`LiteratureManager.buildItems(${JSON.stringify(id)})[${index}]`);
        assert.equal(await evaluate("document.querySelector('#promptKana .prompt-progress').textContent"), item.text);
        assert.equal(await evaluate("document.getElementById('promptFurigana').textContent"), item.source);
        await keys(await evaluate(`InputEngine.preferredRomaji(${JSON.stringify(item.text)})`)); await afterItem();
      }
      assert.equal(await evaluate("document.getElementById('resultOverlay').hidden"), false);
      assert.equal(await evaluate(`SaveManager.ensure().learning.books[${JSON.stringify(id)}].accuracy`), 1);
      assert.equal(await evaluate("document.querySelector('.result-speed')===null"), true);
    }
    await screenshot("literature-new-work-result.png");
    await evaluate("TrainingManager.stop(false);window.__booksBefore=JSON.stringify(SaveManager.ensure().learning.books);window.__bookBackup=SaveManager.exportBackup();SaveManager.reset();SaveManager.restoreBackup(__bookBackup);");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure().learning.books)===__booksBefore"), true);
    const books = await evaluate("SaveManager.ensure().learning.books");
    assert.equal(Object.keys(books).length, 5);
    await send("Page.reload"); await delay(150); await ready();
    assert.deepEqual(await evaluate("SaveManager.ensure().learning.books"), books);
    await evaluate("LearningManager.open('reading');");
    assert.equal(await evaluate("document.querySelectorAll('.reading-books p').length"), 5);
    await evaluate("LiteratureManager.open('poetry');document.getElementById('literatureAuthor').value='金子みすゞ';document.getElementById('literatureAuthor').dispatchEvent(new Event('change'));");
    assert.equal(await evaluate("document.querySelectorAll('[data-literature-work]').length"), 3);
    assert.ok(await evaluate("[...document.querySelectorAll('.library-work small')].some(el=>el.textContent.includes('うちきった'))"));
    await screenshot("literature-misuzu-library.png");
    await evaluate("NindaApp.showScreen('S6');");
    assert.equal(await evaluate("document.getElementById('versionLabel').textContent.endsWith('v1.28.0')"), true);
  });

  await test("advanced library and long excerpts fit both themes and widths; grade return has no speed DOM", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.setSetting('teacherMode',true);SaveManager.setSetting('textSize','large');SaveManager.setSetting('lineSpacing','wide');SaveManager.setSetting('reduceMotion',true);");
    for (const width of [1366, 1024]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 768, deviceScaleFactor: 1, mobile: false });
      for (const theme of ["night", "light"]) {
        await evaluate(`SaveManager.setSetting('display',${JSON.stringify(theme)});NindaApp.applyTheme();LiteratureManager.open('classic');`);
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        await screenshot(`literature-library-${theme}-${width}.png`);
        await evaluate("LiteratureManager.startWork('makura');");
        const input = await evaluate("InputEngine.preferredRomaji(LiteratureManager.buildItems('makura')[0].text)");
        await keys(input.slice(0, -1));
        const rect = await evaluate("(()=>{const r=document.querySelector('#promptKana .current').getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()");
        assert.ok(rect.top >= 0 && rect.bottom <= 768 && rect.left >= 0 && rect.right <= width, JSON.stringify(rect));
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        await screenshot(`literature-excerpt-${theme}-${width}.png`);
        await evaluate("TrainingManager.stop(false);");
      }
    }
    await evaluate("SaveManager.setSetting('teacherMode',false);SaveManager.setSetting('textSize','normal');SaveManager.setSetting('lineSpacing','normal');NindaApp.applyTheme();NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'kyu9',items:[{text:'asdf',kind:'in'}],guideLevel:3,mode:'training'});");
    assert.equal(await evaluate("document.querySelector('#S2').classList.contains('literature-mode')"), false);
    assert.equal(await evaluate("/KPM|スコア|残り/.test(document.getElementById('trainingStats').textContent)"), false);
    await keys("asdf"); await afterItem();
    assert.equal(await evaluate("document.querySelector('.result-speed')===null"), true);
    await evaluate("TrainingManager.stop(false);");
  });

  await test("all new passage layouts keep the final current unit visible with large text", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.setSetting('teacherMode',true);SaveManager.setSetting('textSize','large');SaveManager.setSetting('lineSpacing','wide');NindaApp.applyTheme();window.__candidates=LiteratureManager.works().flatMap(w=>w.passages).filter(p=>!p.ref);");
    const length = await evaluate("__candidates.length");
    assert.equal(length, 24);
    for (const width of [1366, 1024]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height: 768, deviceScaleFactor: 1, mobile: false });
      for (let index = 0; index < length; index += 1) {
        await evaluate(`NindaApp.showScreen('S2');TrainingManager.startRunner({screen:'S2',stageId:'literature',presentation:'literature',title:'長文表示のテスト',guideLevel:1,mode:'training',advice:false,items:[{...__candidates[${index}],text:__candidates[${index}].kana,kind:'sentence'}]});`);
        const input = await evaluate(`InputEngine.preferredRomaji(__candidates[${index}].kana)`);
        await keys(input.slice(0, -1));
        const rect = await evaluate("(()=>{const r=document.querySelector('#promptKana .current').getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};})()");
        assert.ok(rect.top >= 0 && rect.bottom <= 768 && rect.left >= 0 && rect.right <= width, `${width} candidate ${index + 1}: ${JSON.stringify(rect)}`);
        assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth"), true);
        await evaluate("TrainingManager.stop(false);");
      }
    }
    assert.equal(await evaluate("LiteratureManager.works().length"), 28);
  });

  await test("teacher lesson export is ephemeral; readability settings persist on reload", async () => {
    await fresh("kyu5");
    await evaluate(`SaveManager.setSetting('teacherMode',true);LearningManager.open('lessons');window.__lessonBefore=JSON.stringify(SaveManager.ensure());document.getElementById('lessonTitle').value='はなの巻';document.getElementById('lessonStage').value='kyu5';document.getElementById('lessonStage').dispatchEvent(new Event('change'));document.getElementById('lessonKind').value='word';document.getElementById('lessonItems').value='はな\\nねこ';document.getElementById('lessonRights').checked=true;window.__createUrl=URL.createObjectURL;URL.createObjectURL=blob=>{window.__exportedLesson=blob;return __createUrl(blob);};window.__anchorClick=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){};document.getElementById('lessonForm').requestSubmit();URL.createObjectURL=__createUrl;HTMLAnchorElement.prototype.click=__anchorClick;`);
    const lesson = JSON.parse(await evaluate("__exportedLesson.text()"));
    assert.deepEqual(lesson.items, ["はな", "ねこ"]); assert.equal(lesson.stageId, "kyu5");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__lessonBefore"), true);
    await evaluate("NindaApp.showScreen('S6');document.querySelector('[data-readability=textSize]').click();document.querySelector('[data-readability=lineSpacing]').click();document.querySelector('[data-readability=fingerSymbols]').click();document.querySelector('[data-readability=reduceMotion]').click();");
    await send("Page.reload"); await delay(150); await ready();
    assert.equal(await evaluate("document.body.dataset.textSize"), "large");
    assert.equal(await evaluate("document.body.dataset.lineSpacing"), "wide");
    assert.equal(await evaluate("SaveManager.ensure().settings.fingerSymbols"), true);
    assert.equal(await evaluate("document.body.dataset.reduceMotion"), "true");
  });

  await test("observation rubric remains ephemeral and prints one page", async () => {
    await fresh("kyu5");
    await evaluate(`NindaApp.showScreen('S6');window.__beforeObservation=JSON.stringify(SaveManager.ensure());document.querySelector('.observation-tools').open=true;document.querySelector('[data-observation=home]').click();window.__nativePrint=window.print;window.print=()=>window.__rubric=document.getElementById('printLicense').innerHTML;document.getElementById('printObservationButton').click();window.print=__nativePrint;`);
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())===__beforeObservation"), true);
    assert.ok(await evaluate("__rubric.includes('☑')&&__rubric.includes('先生のメモ')"));
    await evaluate("document.getElementById('printLicense').innerHTML=__rubric;");
    const rubric = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    const bytes = Buffer.from(rubric.data, "base64");fs.writeFileSync(path.join(output,"observation.pdf"),bytes);
    assert.equal((bytes.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length, 1);
    await evaluate("NindaApp.showScreen('S5');");
  });

  await test("kanji badges: medals, mastery, no spoilers and earned progress at small widths", async () => {
    for (const [width,height,theme] of [[1366,768,"night"],[1024,600,"light"],[759,600,"night"],[320,600,"light"]]) {
      await fresh();
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      await evaluate(`SaveManager.update(s=>{
        s.dan="genin";
        s.battle.book=["sumi-kozo"];
        s.battle.wins={"sumi-kozo":{count:9,atLeast:false}};
        s.battle.readIds=KanjiBattleWords.poolForGrades([10,9]).slice(0,-1).map(q=>q.id);
        Object.assign(s.settings,{display:'${theme}',textSize:'large',lineSpacing:'wide',reduceMotion:true});
      });NindaApp.showScreen('S1');KanjiBattleManager.open()`);
      const fits = () => evaluate("Array.from(document.querySelectorAll('.menu-dialog,.menu-card,.kb-reading')).every(e=>e.scrollWidth<=e.clientWidth+1)");
      assert.ok(await fits(), "boss menu "+width);
      assert.ok(await evaluate("!!document.querySelector('.kb-medal.gold') && !document.querySelector('.gp-card .kb-wins,.gp-card .kb-reading')"));
      await screenshot("badges-"+width+".png");
      await clickVisible("[data-menu-card=keiko]");
      assert.ok(await fits(), "grade menu "+width);
      assert.ok(await evaluate("!!document.querySelector('[data-menu-card=keiko-10] .kb-conquer') && !document.querySelector('[data-menu-card=keiko-9] .kb-conquer')"));
      await screenshot("read-"+width+".png");
      await evaluate(`NindaApp.closeMenuModal(false);
        KanjiBattleManager.begin('battle',{enemyId:'sumi-kozo'});
        (() => {
          const original=KanjiBattleEngine.summary;
          const word=KanjiBattleWords.poolForGrades([9]).at(-1);
          try {
            KanjiBattleEngine.summary=b=>({...original(b), outcome:"won", words:1, results:[{...word,read:true}]});
            TrainingManager.finish();
          } finally {KanjiBattleEngine.summary=original;}
        })()`);
      assert.ok(await evaluate(`document.querySelector('.kb-growth').innerText.includes("全語制覇") &&
        !!document.querySelector(".kb-growth .kb-medal.rainbow") &&
        document.querySelector(".result-modal").scrollWidth <= document.querySelector(".result-modal").clientWidth+1 &&
        Array.from(document.querySelectorAll(".result-actions button")).every(b=> {
          const r=b.getBoundingClientRect();
          return r.top>=0 && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        })`), "result "+width);
      await screenshot("conquer-"+width+".png");
      await clickVisible("[data-modal-action=opponents]");
      assert.ok(await evaluate("!!document.querySelector('.kb-medal.rainbow') && !!document.querySelector('[data-menu-card=sumi-kozo] .kb-conquer')"));
    }
    await send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    await fresh();await evaluate("NindaApp.applyTheme()");
  });

  await test("kanji mastery: illustrated battles, fallback, locks and all practice grades", async () => {
    await fresh();
    await evaluate("SaveManager.update(s=>{s.dan='genin';});KanjiBattleManager.open()");
    assert.ok(await evaluate("document.querySelectorAll('.kb-shadow svg').length===7 && document.querySelectorAll('.kb-portrait img').length===1 && !/かみふぶき|黒屏風|墨龍/.test(document.querySelector('.menu-dialog').innerText)"));
    await screenshot("silhouette.png");
    await clickVisible('[data-menu-card="kuro-byobu"]');
    assert.ok(await evaluate("GamePreview.isOpen() && document.querySelector('dialog[open]').innerText.includes('第4戦')"));
    await evaluate("GamePreview.close();NindaApp.closeMenuModal(false);SaveManager.update(s=>{s.battle.book=['sumi-kozo']});KanjiBattleManager.open()");
    assert.ok(await evaluate("document.querySelectorAll('.kb-shadow').length===6 && document.querySelectorAll('.kb-portrait img').length===2"));
    await evaluate("NindaApp.closeMenuModal(false);SaveManager.setSetting('teacherMode',true)");
    for (const [width,height,theme] of [[1024,600,"night"],[759,600,"light"],[390,740,"light"]]) {
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      await evaluate(`SaveManager.update(s=>Object.assign(s.settings,{display:'${theme}',textSize:'large',lineSpacing:'wide',reduceMotion:true}),{allowTeacherWrite:true});NindaApp.showScreen('S1');KanjiBattleManager.open()`);
      assert.ok(await evaluate("document.querySelector('.menu-dialog').scrollWidth<=document.querySelector('.menu-dialog').clientWidth+1"));
      await evaluate("NindaApp.closeMenuModal(false)");
      const before = await evaluate("JSON.stringify(SaveManager.ensure())");
      for (const [index,id] of (await evaluate("KANJI_BATTLE_DATA.enemies.map(e=>e.id).concat('keiko')")).entries()) {
        await evaluate(`KanjiBattleManager.begin('${id==="keiko"?"keiko":"battle"}',{enemyId:'${id}'})`);
        const result=await evaluate(`(async()=>{
          const a=document.querySelector('#kb-actor');
          const img=a.querySelector("img");
          await img.decode();
          await new Promise(resolve=>requestAnimationFrame(resolve));
          const el=a.querySelector("svg,img:only-child");
          const r=el.getBoundingClientRect();
          return [el.tagName.toLowerCase(),r.height>0 && r.left>=0 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1,
            document.getElementById("battleMount").scrollWidth<=document.getElementById("battleMount").clientWidth+1];
        })()`);
        assert.deepEqual(result,["img",true,true],id+" "+width+" "+result);
        if (width===1024 || index===7) await screenshot("enemy-"+width+"-"+id+".png");
        await evaluate("TrainingManager.stop(true)");
      }
      assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())"),before);
    }
    // A missing asset must leave a working, dedicated SVG for every opponent.
    await send("Network.setBlockedURLs",{urls:["*assets/enemies/*"]});
    await send("Network.setCacheDisabled",{cacheDisabled:true});
    try {
      for (const id of await evaluate("KANJI_BATTLE_DATA.enemies.map(e=>e.id)")) {
        await evaluate(`KanjiBattleManager.begin('battle',{enemyId:'${id}'})`);
        await delay(100);
        assert.ok(await evaluate("!!document.querySelector('#kb-actor > svg:only-child:not(.fox)')"),id);
        await evaluate("TrainingManager.stop(true)");
      }
    } finally {
      await send("Network.setBlockedURLs",{urls:[]});
      await send("Network.setCacheDisabled",{cacheDisabled:false});
    }
    for (const grade of await evaluate("KANJI_BATTLE_DATA.keiko.grades")) {
      await evaluate("KanjiBattleManager.openKeiko()");
      assert.equal(await evaluate("Array.from(document.querySelectorAll('[data-menu-card^=keiko-]')).filter(c => c.innerText.includes('20語でおわり')).length"), 13);
      await clickVisible('[data-menu-card="keiko-'+grade+'"]');
      assert.ok(await evaluate("KanjiBattleManager.isRunning()"));
      await evaluate("TrainingManager.stop(true)");
    }
    await send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    await fresh();
  });

  await test("reward scenes keep actions visible, respect motion settings and clear on exit", async () => {
    for (const [width,height,art,theme] of [
      [1366,768,"paper","night"],[1024,600,"paper","light"],[390,640,"paper","night"],
      [1024,600,"scroll","night"],[1024,600,"scroll","light"],[1024,600,"crest","light"],[759,600,"crest","night"],
      [1024,600,"dawn","night"],[1024,600,"dawn","light"],[320,600,"dawn","light"],
      [320,600,"victory","light"],[1366,768,"victory","night"],[1024,600,"target","night"],[390,700,"tea","light"],[1024,600,"tea","night"]
    ]) {
      await fresh();
      await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
      await send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:theme==="night"?"reduce":"no-preference"}]});
      await evaluate(`(() => {
        const art = '${art}', battle = ["tea","target","victory"].includes(art);
        SaveManager.update(s => Object.assign(s.settings,{display:'${theme}',textSize:'large',lineSpacing:'wide',reduceMotion:${width===390}}));
        if (battle) {
          SaveManager.setSetting("teacherMode",true);
          const mode=art==="tea"?"keiko":"battle";
          const original=KanjiBattleEngine.summary;
          KanjiBattleManager.begin(mode,{enemyId:"sumi-kozo"});
          try {
            KanjiBattleEngine.summary = b => ({...original(b), outcome:art==="target"?"lost":"won",reason:"time",
              unread:art==="target"?KanjiBattleWords.poolForGrades([1]).slice(0,20):[]});
            TrainingManager.finish();
          } finally { KanjiBattleEngine.summary=original; }
          return;
        }
        NindaApp.showScreen("S3");
        TrainingManager.startRunner({screen:"S3",stageId:"kyu9",title:"9きゅう「もどりの術」の試し",
          items:[{text:"a",kind:"in"}],mode:"exam",
          onComplete(s,state) {
            Object.assign(s,art==="dawn"?{accuracy:.86,correct:43,miss:7,maxCombo:12}:{accuracy:1,correct:73,miss:0,maxCombo:73});
            state.previousRecord={acc:.8,miss:4,rhythm:"乱"};
            state.outcome={passed:art!=="dawn"};
            if (art==="scroll") SaveManager.grantStageClear("kyu9");
            if (art==="crest") { SaveManager.grantDan("jonin"); SaveManager.grantNickname("kaiden"); }
          },
          renderResult() {
            return "<h2>合格！</h2>";
          }});
        TrainingManager.finish();
      })()`);
      const report = await evaluate(`(() => {
        const h=document.querySelector(".rw-hero"), area=document.querySelector(".result-modal");
        const buttons=[...document.querySelectorAll(".result-actions button")];
        return [h.dataset.art,buttons.length>=2 && buttons.every(b=>{
          const r=b.getBoundingClientRect();
          return !b.disabled && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) && r.bottom<=innerHeight && r.top>=area.getBoundingClientRect().bottom-1 && r.left>=0 && r.right<=innerWidth;
        }),area.scrollWidth<=area.clientWidth+1,h.classList.contains("rw-play"),!!h.querySelector(".rw-perfect")];
      })()`);
      if (!report[1]) { await screenshot("bounds.png"); console.log(await evaluate("Array.from(document.querySelectorAll('.rw-shell,.rw-shell > *, .result-actions button'),e=>[e.className,e.getBoundingClientRect().top,e.getBoundingClientRect().bottom])")); }
      assert.deepEqual(report,[art==="victory"?"paper":art,true,true,theme==="light" && width!==390,!["victory","tea","target","dawn"].includes(art)],art+width+JSON.stringify(report));
      if (theme==="light" && width!==390 && art!=="paper") await delay(1620);
      if (art!=="paper") assert.ok(await evaluate("!document.querySelector('.rw-dust,.rw-play')"));
      if (art==="target") assert.equal(await evaluate("document.querySelectorAll('.battle-unread li').length"),20);
      if (art==="victory") assert.equal(await evaluate("document.querySelector('.rw-seal').textContent"),"勝利");
      if (art==="scroll" && theme==="night") {
        await send("Emulation.setEmulatedMedia",{media:"print"});
        assert.ok(await evaluate("document.querySelector('.rw-hero').getClientRects().length && !document.querySelector('.result-actions').getClientRects().length"));
        const pdf = await send("Page.printToPDF",{printBackground:true,preferCSSPageSize:true});
        const bytes = Buffer.from(pdf.data,"base64");
        fs.writeFileSync(path.join(output,"reward.pdf"),bytes);
        assert.equal((bytes.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length,1);
        await send("Emulation.setEmulatedMedia",{media:"screen"});
      }
      await screenshot("reward-"+art+"-"+width+"-"+theme+".png");
      if (["victory","target","tea"].includes(art)) {
        assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.result-actions button'),b=>b.textContent)"),
          ["もういちど","敵を選ぶ","さとへもどる"]);
        await clickVisible("#resultModalMount [data-modal-action=opponents]");
        assert.ok(await evaluate("document.getElementById('resultOverlay').hidden && document.querySelector('[data-menu-card=sumi-kozo]').getClientRects().length && !KanjiBattleManager.isRunning()"));
        await evaluate("NindaApp.closeMenuModal(false)");
      } else {
        await clickVisible("#resultModalMount [data-modal-action=home]");
      }
      assert.ok(await evaluate("!document.querySelector('.rw-hero,.rw-dust') && NindaApp.currentScreen()==='S1'"));
    }
    await send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setEmulatedMedia",{features:[]});
    await fresh(); await evaluate("NindaApp.applyTheme()");
  });

  await test("hero opens the sample before genin and the opponent list afterwards", async () => {
    await fresh("kyu6");
    await evaluate("NindaApp.showScreen('S1');window.scrollTo(0,0)");
    await send("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
    await evaluate("document.body.dataset.reduceMotion='false'");
    await evaluate("window.heroMovieTest=document.getElementById('heroMovie');heroMovieTest.play()");
    assert.ok(await evaluate("heroMovieTest.muted && heroMovieTest.loop && heroMovieTest.videoWidth===640"));
    await clickVisible("#heroMotion");
    assert.ok(await evaluate("heroMovieTest.paused"));
    await clickVisible("#heroMotion");
    await evaluate("document.body.dataset.reduceMotion='true'");
    assert.ok(await evaluate("heroMovieTest.paused && document.getElementById('heroMotion').hidden"));
    await evaluate("document.body.dataset.reduceMotion='false'");
    const before = await evaluate("JSON.stringify(SaveManager.ensure())");
    for (const [width,height,theme] of [[1366,768,"night"],[1024,600,"light"],[759,600,"night"],[390,844,"light"],[320,600,"night"]]) {
      await send("Emulation.setDeviceMetricsOverride", {width,height,deviceScaleFactor:1,mobile:false});
      await evaluate(`Object.assign(document.body.dataset,{theme:'${theme}',textSize:'large',lineSpacing:'wide'})`);
      await screenshot("hero-"+width+".png");
      assert.ok(await evaluate(`(() => {
        const hero = document.getElementById("battleHero"), r = hero.getBoundingClientRect();
        return hero.dataset.locked === "true" && r.bottom <= innerHeight && hero.scrollWidth <= hero.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth && r.bottom <= document.querySelector(".home-grid").getBoundingClientRect().top;
      })()`), String(width));
    }
    await clickVisible("#battleHero");
    assert.equal(await evaluate("document.querySelector('dialog.gp').dataset.scene"), "kanji-jin");
    await clickVisible("[data-close]");
    assert.equal(await evaluate("document.activeElement.id"), "battleHero");
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())"), before);
    await send("Emulation.setDeviceMetricsOverride", {width:1366,height:768,deviceScaleFactor:1,mobile:false});
    for (const teacher of [true,false]) {
      await evaluate(`SaveManager.setSetting('teacherMode',${teacher});if(!${teacher})SaveManager.update(s=>{s.dan='genin';s.currentStage=s.unlockedStage='kyu1'});NindaApp.showScreen('S1');window.scrollTo(0,0)`);
      if (!teacher) await screenshot("hero-open.png");
      await clickVisible("#battleHero");
      assert.equal(await evaluate("document.querySelector('[data-menu-card=sumi-kozo]').getAttribute('aria-disabled')"),"false");
      await evaluate("NindaApp.closeMenuModal(true)");
    }
  });

  await test("preview loop, pause, jump, focus, keyboard and cleanup never write progress", async () => {
    await send("Emulation.setEmulatedMedia", { features: [{name:"prefers-reduced-motion",value:"no-preference"}] });
    await send("Emulation.setDeviceMetricsOverride", {width:1024,height:600,deviceScaleFactor:1,mobile:false});
    await fresh("kyu3");
    await evaluate("NindaApp.showScreen('S1')");
    const before = await evaluate("JSON.stringify(SaveManager.ensure())");
    const baseline = await evaluate("__timers.size");
    await clickVisible("#gameSamples");
    assert.equal(await evaluate("document.querySelectorAll('.gp-card[data-preview-locked=true]').length"), 20);
    await screenshot("preview-cards.png");
    assert.doesNotMatch(await evaluate("document.querySelector('.gp-list').innerText"), /特上忍|影の道|KPM|WPM|打.分|びょう|スコア/);
    await clickVisible("[data-menu-card=kanji-jin]");
    assert.equal(await evaluate("__timers.size"), baseline + 1);
    assert.equal(await evaluate("__advance(3300);document.querySelector('.gp').dataset.frame"), "1");
    assert.ok(await evaluate("document.querySelector('.gp-keys b').textContent.length > 0"));
    await screenshot("preview-typing.png");
    assert.ok(await evaluate("document.querySelector('.gp-kana b').textContent.length > 0"));
    await clickVisible(".gp-play");
    assert.equal(await evaluate("__advance(3000);document.querySelector('.gp').dataset.frame"), "1");
    await clickVisible(".gp [data-frame='2']");
    assert.match(await evaluate("document.querySelector('.gp-kana').textContent"), /たおした/);
    await clickVisible(".gp-play");
    assert.equal(await evaluate("__advance(1200);document.querySelector('.gp').dataset.frame"), "0");
    assert.equal(await evaluate("__key('Escape');document.activeElement.dataset.menuCard"), "kanji-jin");
    assert.equal(await evaluate("__timers.size"), baseline);
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())"), before);
    await clickVisible("[data-menu-card=kanji-jin]");
    await clickVisible("[data-practice]");
    await clickVisible("[data-menu-card=keiko-10]");
    assert.ok(await evaluate("KanjiBattleManager.isRunning() && document.getElementById('kb-remaining').hidden"));
    await evaluate("TrainingManager.stop(true);NindaApp.showScreen('S1')");
    await clickVisible("#gameSamples");
    await clickVisible("[data-menu-card=courier]");
    await clickVisible("[data-next]");
    assert.ok(await evaluate("document.querySelector('#menuModalTitle').textContent.includes('3きゅう')"));
    assert.equal(await evaluate("__timers.size"), baseline);
    await evaluate("NindaApp.closeMenuModal(true)");
  });

  await test("preview reduced motion, teacher, nested locks and viewport bounds", async () => {
    await fresh("kyu1");
    await evaluate("SaveManager.update(s=>{s.dan='genin'});NindaApp.showScreen('S1');NindaApp.openBanzukeCourseMenu()");
    const baseline = await evaluate("__timers.size");
    await clickVisible("[data-menu-card=michi-chunin]");
    assert.equal(await evaluate("document.querySelector('.gp').dataset.scene"), "shippu");
    assert.equal(await evaluate("TrainingManager.isActive()"), false);
    await evaluate("document.body.dataset.reduceMotion='true'");
    assert.equal(await evaluate("__timers.size"), baseline);
    await clickVisible(".gp-play");
    assert.equal(await evaluate("__advance(6600);document.querySelector('.gp').dataset.frame"), "1");
    await clickVisible("[data-next]");
    assert.ok(await evaluate("document.querySelector('[data-menu-card=word-jissen]')!==null"));
    await clickVisible("[data-menu-card=courier]");
    await clickVisible("[data-menu-card=yama-bin]");
    assert.equal(await evaluate("document.querySelector('.gp').dataset.scene"), "courier");
    await evaluate("NindaApp.closeMenuModal(true);SaveManager.setSetting('teacherMode',true);NindaApp.showScreen('S1');document.body.dataset.reduceMotion='false'");
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const before = await evaluate("JSON.stringify(SaveManager.ensure())");
    await clickVisible("#gameSamples");
    for (const [width,height] of [[1366,768],[1024,600],[759,600],[390,844],[320,600]]) {
      await send("Emulation.setDeviceMetricsOverride", { width,height,deviceScaleFactor:1,mobile:false });
      for (const theme of ["light","night"]) {
        await evaluate(`Object.assign(document.body.dataset,{theme:'${theme}',textSize:'large',lineSpacing:'wide'})`);
        const issues = await evaluate(`(() => {
          const errors = [];
          for(const card of document.querySelectorAll('.gp-card')) {
            card.click();
            const d = document.querySelector('dialog.gp');
            const rect = d.getBoundingClientRect();
            const rows = Array.from(d.children, e => e.getBoundingClientRect());
            if (rows.some((r,i) => i && r.top < rows[i-1].bottom - 1)) errors.push("overlap");
            if (card.closest('.menu-dialog').scrollWidth > card.closest('.menu-dialog').clientWidth + 1) errors.push("menu");
            if(rect.left < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1 ||
              d.scrollWidth > d.clientWidth + 1 || card.scrollWidth > card.clientWidth + 1 ||
              document.documentElement.scrollWidth > innerWidth + 1 ||
              (innerWidth >= 759 && d.scrollHeight > d.clientHeight + 1)) errors.push([card.dataset.menuCard, d.scrollWidth,d.clientWidth,d.scrollHeight,d.clientHeight,document.documentElement.scrollWidth]);
            if(d.querySelector('.gp-play').textContent !== 'つぎのコマ' || __timers.size !== ${baseline}) errors.push('motion');
            d.querySelector('[data-close]').click();
          }
          return errors;
        })()`);
        assert.deepEqual(issues, [], JSON.stringify({width,theme,issues:issues.slice(0,2)}));
      }
    }
    assert.equal(await evaluate("JSON.stringify(SaveManager.ensure())"), before);
    await send("Emulation.setEmulatedMedia", { features: [] });
    await send("Emulation.setDeviceMetricsOverride", { width:1366,height:768,deviceScaleFactor:1,mobile:false });
    await evaluate("NindaApp.closeMenuModal(true);SaveManager.setSetting('teacherMode',false);NindaApp.applyTheme()");
  });


  await test("broken save cancellation never writes the original key", async () => {
    await fresh();
    const backup = await evaluate("SaveManager.exportBackup()");
    await evaluate("localStorage.setItem('nindaDoSaveV1','{')");
    await send("Page.reload"); await delay(150); await ready();
    assert.ok(await evaluate(`(()=>{window.confirm=()=>false;
      document.querySelector('#nameForm button[type=submit]').click();
      return !document.querySelector('#brokenSave').hidden && NindaApp.currentScreen()==='S0' &&
        localStorage.nindaDoSaveV1==='{' && !localStorage.getItem('nindaDoSaveV1.broken')})()`));
    assert.ok(await evaluate("brokenSave.matches('[role=alert]') && brokenSave.getClientRects().length && brokenSave.innerText.includes('記録はのこしてあります')"));
    const second = "  壊れた記録\r\n[";
    for (const original of ["{",second]) {
      if (original === second) {
        await evaluate("localStorage.nindaDoSaveV1="+JSON.stringify(second));
        await send("Page.reload"); await delay(150); await ready();
      }
      for (const accept of [false,true]) {
        await evaluate(`(async()=>{
          window.confirm=()=>${accept};
          const dt=new DataTransfer();
          dt.items.add(new File([${JSON.stringify(backup)}],"record.json",{type:"application/json"}));
          recoverFile.files=dt.files;
          await recoverFile.onchange();
        })()`);
        assert.equal(await evaluate("NindaApp.currentScreen()"),accept?"S1":"S0");
        if (!accept) assert.equal(await evaluate("localStorage.nindaDoSaveV1"),original);
        else assert.equal(await evaluate("SaveManager.load().name"),"てすと");
        assert.equal(await evaluate("localStorage.getItem('nindaDoSaveV1.broken')"),accept || original===second ? "{" : null);
        assert.equal(await evaluate("localStorage.getItem('nindaDoSaveV1.broken.2')"),accept && original===second ? second : null);
      }
    }
    await evaluate("delete window.confirm;NindaApp.showScreen('S6')");
    assert.equal(await evaluate("document.querySelectorAll('.backup-tools details button').length"),0);
    await evaluate("SaveManager.setSetting('teacherMode',true);NindaApp.showScreen('S6')");
    assert.equal(await evaluate("document.querySelectorAll('.backup-tools details button').length"),2);
    assert.equal(await evaluate(`(async()=>{
      const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
      let data;
      try {
        URL.createObjectURL=blob=>{data=blob;return create.call(URL,blob)};
        HTMLAnchorElement.prototype.click=()=>{};
        document.querySelectorAll(".backup-tools details button")[1].click();
        return await data.text();
      } finally {URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click}
    })()`),second);
    await evaluate("SaveManager.setSetting('teacherMode',false);localStorage.removeItem('nindaDoSaveV1.broken');localStorage.removeItem('nindaDoSaveV1.broken.2')");
    await send("Page.reload"); await delay(150); await ready();
  });
  await test("legend and pace: keyboard, teacher demo, wardrobe and diploma", async () => {
    await fresh("kyu1");
    await send("Emulation.setDeviceMetricsOverride",{width:1024,height:600,deviceScaleFactor:1,mobile:false});
    await evaluate(`SaveManager.setSetting("teacherMode",true); NindaApp.showScreen("S1");
      window.__legendBefore=localStorage.nindaDoSaveV1;KanjiBattleManager.open()`);
    await waitForState("document.activeElement.dataset.menuCard==='keiko'");
    assert.ok(await evaluate(`(()=>{
      const cards=[...document.querySelectorAll(".menu-card:has(.kb-portrait)")];
      const top=cards[0].getBoundingClientRect().top;
      const first=cards.filter(c=>Math.abs(c.getBoundingClientRect().top-top)<1);
      return first.every(c=>{
        const r=c.getBoundingClientRect();
        return r.height>0 && r.top>=0 && r.bottom<=innerHeight &&
          c.contains(document.elementFromPoint(r.left+r.width/2,r.bottom-2));
      });
    })()`));
    await evaluate("document.querySelector('.kb-pace input').focus()");
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39});
    assert.ok(await evaluate("document.querySelector('.kb-pace input:checked').value==='slow'"));
    await evaluate("document.querySelector('[data-menu-card=niji-hoo]').click()");
    assert.ok(await evaluate("battleMount.innerText.includes('5:00') && !!battleMount.querySelector('svg')"));
    await evaluate("TrainingManager.stop(true);KanjiBattleManager.open();document.querySelector('[data-menu-card=kanji-certificate]').click()");
    assert.ok(await evaluate("menuOverlay.hidden && !!document.querySelector('#printKanjiLicense')"));
    assert.ok(await evaluate(`(()=>{
      const paper=document.querySelector("#S5 .kb-diploma");
      const center=el=>{const r=el.getBoundingClientRect();return r.left+r.width/2};
      const rows=[...paper.querySelectorAll(".kb-seals span")].map(el=>el.offsetTop);
      return Math.abs(center(paper)-center(paper.querySelector("svg")))<1 &&
        rows.length===12 && new Set(rows).size===2 && rows[6]===rows[11] && rows[5]===rows[0];
    })()`));
    await evaluate("KanjiBattleManager.open();document.querySelector('[data-menu-card=hachiyo]').click();document.querySelector('[data-hachiyo]').click()");
    assert.ok(await evaluate("!!document.querySelector('.wardrobe-preview [data-head=head-hachiyo]') && localStorage.nindaDoSaveV1===__legendBefore"));
    await fresh();
  });
  await test("license and poster stay one A4 page", async () => {
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await evaluate("NindaApp.showScreen('S5');");
    const license = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    const licenseBytes = Buffer.from(license.data, "base64"); fs.writeFileSync(path.join(output, "license.pdf"), licenseBytes);
    assert.equal((licenseBytes.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length, 1);
    await send("Page.navigate", { url: pathToFileURL(path.join(root, "poster.html")).href }); await delay(100); await ready("GuideRenderer");
    const poster = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
    const posterBytes = Buffer.from(poster.data, "base64"); fs.writeFileSync(path.join(output, "poster.pdf"), posterBytes);
    assert.equal((posterBytes.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length, 1);
  });

  assert.equal(errors.length, 0, JSON.stringify(errors));
  assert.equal(network.filter((url) => /^https?:/.test(url)).length, 0);
  const fileNetwork = network.slice();
  await test("PWA installs its whole scoped shell, waits for open games and plays after an offline cold launch",
    () => checkPwa({root, send, evaluate, delay}));
  assert.equal(errors.length, 0, JSON.stringify(errors));
  assert.ok(network.slice(fileNetwork.length).every(url => !/^https?:/.test(url) || new URL(url).hostname === "127.0.0.1"));
  fs.writeFileSync(path.join(output, "results.json"), JSON.stringify({ tests: count, errors, network: fileNetwork, pwaRequests: network.length - fileNetwork.length }, null, 2));
  console.log(`OK browser regressions: ${count} tests; artifacts: ${output}`);
  await send("Browser.close");
} finally { if (ws) ws.close(); browser.kill(); }
