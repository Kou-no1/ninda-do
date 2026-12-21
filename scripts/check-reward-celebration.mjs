import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
for (const file of ["data/rank-data","data/nickname-data","data/jutsu-data","js/reward-celebration"])
  vm.runInContext(fs.readFileSync(new URL("../"+file+".js",import.meta.url),"utf8"),ctx);
const {describe,snapshot} = ctx.RewardCelebration;
const save = {scrolls:[],nicknames:[],dan:"none"};
const state = {config:{title:"試し"},outcome:{passed:true},rewardBefore:snapshot(save)};
const stats = {accuracy:1,miss:0,correct:15};
const view = (extra={}, summary=stats, teacher=false) => describe({...state,...extra},summary,save,teacher);
assert.equal(view().art,"paper");
assert.equal(view({outcome:{passed:true,flawless:false}}).perfect,false);
assert.equal(view().tone,"celebrate");
assert.equal(view({}, {...stats,accuracy:.999,miss:1}).perfect,false);
save.scrolls.push("moji");
assert.equal(view().art,"scroll");
assert.equal(view().perfect,true);
assert.match(view().line,/文字/);
save.nicknames.push("kaiden");
assert.equal(view().art,"crest");
assert.equal(view().scroll,true);
save.dan="jonin";
assert.match(view().line,/上忍.*免許皆伝/);
assert.equal(view({},stats,true).art,"paper");
assert.equal(view({outcome:null,rewardBefore:snapshot(save)}),null);
const failed = {outcome:{passed:false},previousRecord:{acc:.7,miss:4}};
assert.equal(view(failed).tone,"encourage");
assert.match(view(failed).line,/30ポイント/);
assert.match(view(failed,{accuracy:.7,miss:2}).line,/2回/);
assert.doesNotMatch(view(failed,stats,true).line,/まえより/);
const battle = (outcome,mode="battle",reason="")=>view({rewardBattle:{outcome,mode,reason,enemyName:"墨"}} );
assert.equal(battle("won").seal,"勝利");
assert.equal(battle("lost").art,"target");
assert.equal(battle("lost","battle","time").tone,"encourage");
assert.equal(battle("draw").tone,"calm");
assert.equal(battle("won","keiko").art,"tea");
assert.equal(battle("aborted"),null);
console.log("OK reward celebration: 22 assertions");

// Exercise the real SE gate and cancellation without needing audio hardware.
let se = false;
const notes = [];
const param = {setValueAtTime(){},exponentialRampToValueAtTime(){}};
ctx.SaveManager = {load:()=>({settings:{se,voice:false}})};
ctx.document = {addEventListener(type,fn){if(type==="keydown") fn();},removeEventListener(){}};
ctx.window = {AudioContext:class {
  currentTime=0;
  createOscillator() {
    const note = {frequency:param,connect:x=>x,start(){},stop(time){this.end=time;}};
    notes.push(note);
    return note;
  }
  createGain(){return {gain:param,connect(){}};}
}};
vm.runInContext(fs.readFileSync(new URL("../js/audio-manager.js",import.meta.url),"utf8"),ctx);
se=true;
ctx.AudioManager.init();
se=false;
ctx.AudioManager.reward(true);
assert.equal(notes.length,0);
se=true;
const stop=ctx.AudioManager.reward(false);
assert.equal(notes.length,2);
stop();
assert.ok(notes.every(x=>x.end===undefined));
ctx.AudioManager.reward(true);
assert.equal(notes.length,8);
console.log("OK reward audio: 4 assertions");
