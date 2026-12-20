// 漢字の読みバトル用の語彙データ変換スクリプト。
//
//   node scripts/build-kanji-yomi.mjs [--kanken <kankenリポジトリのパス>] [--check]
//
// Kou-no1/kanken の10〜5級「読み」問題(data/grades/<級>/questions/q_yomi.json)を、
// 忍打道が読み込む data/words/kanji-yomi.js に変換する。
//   - 小学生に不適切な語は EXCLUDE_WORDS / EXCLUDE_PATTERNS で除外し、除外した語を全件ログ出力する。
//   - 入力エンジンで打てない読み・重複語も除外し、理由つきでログ出力する。
//   - --check を付けると、ファイルを書かずに現在の data/words/kanji-yomi.js と一致するかだけ確かめる。
// 元データは JMdict / KANJIDIC2 由来(CC BY-SA 4.0)。出典表示は ATTRIBUTION.md を参照。

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "data/words/kanji-yomi.js");
const GRADES = [10, 9, 8, 7, 6, 5];
const ALL_KEYS = "abcdefghijklmnopqrstuvwxyz-.,".split("");

// ---- 除外リスト(オーナー決定: 殺人・毒薬・犯罪・暴力・自殺・性表現など) -------------------------
// 語そのものを指定する(完全一致)。判断を人が読めるよう、理由を添える。
export const EXCLUDE_WORDS = [
  ["毒薬", "毒・殺傷"], ["劇薬", "毒・薬物"], ["罪状", "犯罪"], ["傷害", "暴行・犯罪"],
  ["業病", "差別的な古い言い方"], ["敵討ち", "殺傷・復讐"], ["兵器", "武器"],
  ["洋酒", "飲酒"], ["酒場", "飲酒"], ["酒屋", "飲酒"], ["梅酒", "飲酒"], ["酒蔵", "飲酒"]
];
// 語の中に含まれていたら除外する字・語。まだ元データにない語も、将来の取り込みに備えて入れておく。
export const EXCLUDE_PATTERNS = [
  ["殺", "殺人・自殺・殺す"], ["犯", "犯罪・犯す"], ["暴力", "暴力"], ["暴行", "暴力"],
  ["自害", "自殺"], ["自決", "自殺"], ["心中", "自殺"], ["首吊", "自殺"], ["縊", "自殺"],
  ["死体", "死"], ["死亡", "死"], ["死刑", "死・刑罰"], ["死ぬ", "死"], ["死骸", "死"], ["遺体", "死"], ["屍", "死"],
  ["処刑", "刑罰"], ["拷問", "暴力"], ["虐待", "暴力"], ["虐殺", "殺人"], ["斬", "殺傷"],
  ["強盗", "犯罪"], ["誘拐", "犯罪"], ["拉致", "犯罪"], ["麻薬", "薬物"], ["覚醒剤", "薬物"], ["賭博", "賭け事"],
  ["爆弾", "武器"], ["拳銃", "武器"], ["銃", "武器"], ["刃物", "武器"],
  ["性交", "性表現"], ["性欲", "性表現"], ["性器", "性表現"], ["売春", "性表現"], ["裸", "性表現"],
  ["乳房", "性表現"], ["淫", "性表現"], ["痴漢", "性表現"], ["痴", "性表現"], ["姦", "性表現"], ["娼", "性表現"],
  ["妊娠", "性表現"], ["肛", "性表現"], ["糞", "排せつ"], ["尿", "排せつ"],
  ["飲酒", "飲酒"], ["酔", "飲酒"], ["煙草", "喫煙"], ["喫煙", "喫煙"]
];
export function excludeReason(word) {
  const exact = EXCLUDE_WORDS.find(([text]) => text === word);
  if (exact) return exact[1];
  const hit = EXCLUDE_PATTERNS.find(([text]) => word.includes(text));
  return hit ? `${hit[1]}(「${hit[0]}」を含む)` : "";
}

function parseArgs(argv) {
  const args = { kanken: process.env.KANKEN_DIR || path.resolve(ROOT, "../kanken"), check: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--kanken") args.kanken = path.resolve(argv[++i] || "");
    else if (argv[i] === "--check") args.check = true;
    else throw new Error(`知らない引数です: ${argv[i]}`);
  }
  return args;
}

function loadInputEngine() {
  const context = vm.createContext({ console, globalThis: {} });
  context.globalThis = context;
  for (const file of ["data/romaji-data.js", "js/input-engine.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), "utf8"), context, { filename: file });
  }
  return context.InputEngine;
}

function sourceCommit(kankenDir) {
  try {
    const head = fs.readFileSync(path.join(kankenDir, ".git/HEAD"), "utf8").trim();
    if (!head.startsWith("ref: ")) return head.slice(0, 7);
    const ref = path.join(kankenDir, ".git", head.slice(5));
    if (fs.existsSync(ref)) return fs.readFileSync(ref, "utf8").trim().slice(0, 7);
    const packed = fs.readFileSync(path.join(kankenDir, ".git/packed-refs"), "utf8").split("\n").find((line) => line.endsWith(head.slice(5)));
    return packed ? packed.slice(0, 7) : "unknown";
  } catch (error) {
    return "unknown";
  }
}

export function convert(kankenDir, engine) {
  const grades = {};
  const excluded = [];
  const dropped = [];
  const seenWords = new Map();
  for (const grade of GRADES) {
    const file = path.join(kankenDir, "data/grades", String(grade), "questions/q_yomi.json");
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    const list = [];
    for (const question of data.questions) {
      const word = String(question.word || "").trim();
      const reading = String(question.reading || question.answer || "").trim();
      const id = String(question.id || "").startsWith(`g${grade}-`) ? question.id : `g${grade}-${question.id}`;
      const label = `${grade}級 ${id} ${word}（${reading}）`;
      if (!word || !reading) { dropped.push(`${label}: 語または読みが空`); continue; }
      const reason = excludeReason(word);
      if (reason) { excluded.push(`${label}: ${reason}`); continue; }
      if (question.answer && question.answer !== reading) { dropped.push(`${label}: 答えと読みが一致しない`); continue; }
      if (!engine.isTypeable(reading, ALL_KEYS)) { dropped.push(`${label}: 入力エンジンで打てない読み`); continue; }
      if (seenWords.has(word)) { dropped.push(`${label}: 重複語(${seenWords.get(word)}と同じ)`); continue; }
      seenWords.set(word, `${grade}級`);
      list.push([id, word, reading]);
    }
    grades[grade] = list;
  }
  return { grades, excluded, dropped };
}

function render(result, commit) {
  const total = Object.values(result.grades).reduce((sum, list) => sum + list.length, 0);
  const counts = Object.fromEntries(Object.entries(result.grades).map(([grade, list]) => [grade, list.length]));
  const rows = GRADES.map((grade) => `    "${grade}": [\n${result.grades[grade].map((row) => `      ${JSON.stringify(row)}`).join(",\n")}\n    ]`).join(",\n");
  return `/*
 * 漢字の読みバトル 語彙データ(自動生成: scripts/build-kanji-yomi.mjs。手で直さず、変換スクリプトを直して作り直すこと)
 *
 * 出典: Kou-no1/kanken (commit ${commit}) の10〜5級「読み」問題。
 *       元の読みは JMdict / KANJIDIC2 (c) Electronic Dictionary Research and Development Group 由来。
 * ライセンス: Creative Commons 表示-継承 4.0 国際 (CC BY-SA 4.0) https://creativecommons.org/licenses/by-sa/4.0/
 *       このファイルは上記データを加工(級別の抽出・不適切語の除外・形式変換)したもので、同じ CC BY-SA 4.0 で公開する。
 *       詳しい出典・変更点は ATTRIBUTION.md を参照。
 * 形式: grades[級] = [[id, 漢字の語, ひらがなの読み], ...]  /  合計 ${total} 語
 */
const KANJI_YOMI = globalThis.KANJI_YOMI = {
  license: "CC BY-SA 4.0",
  source: "Kou-no1/kanken@${commit} (JMdict/KANJIDIC2)",
  counts: ${JSON.stringify(counts)},
  grades: {
${rows}
  }
};
`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(path.join(args.kanken, "data/grades"))) {
    console.error(`kankenリポジトリが見つかりません: ${args.kanken}\n--kanken <パス> か環境変数 KANKEN_DIR で指定してください。`);
    process.exit(2);
  }
  const result = convert(args.kanken, loadInputEngine());
  const commit = sourceCommit(args.kanken);
  console.log(`除外した語 ${result.excluded.length} 件:`);
  result.excluded.forEach((line) => console.log(`  除外 ${line}`));
  console.log(`取り込まなかった語(不備・重複) ${result.dropped.length} 件:`);
  result.dropped.forEach((line) => console.log(`  不採用 ${line}`));
  const text = render(result, commit);
  const total = Object.values(result.grades).reduce((sum, list) => sum + list.length, 0);
  if (args.check) {
    const same = fs.existsSync(OUT) && fs.readFileSync(OUT, "utf8") === text;
    console.log(same ? `OK data/words/kanji-yomi.js は変換結果と一致 (${total}語)` : "NG data/words/kanji-yomi.js が変換結果と一致しません");
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(OUT, text);
  console.log(`書きだしました: data/words/kanji-yomi.js (${total}語, ${(Buffer.byteLength(text) / 1024).toFixed(0)}KB)`);
  console.log("級別: " + GRADES.map((grade) => `${grade}級 ${result.grades[grade].length}`).join(" / "));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
