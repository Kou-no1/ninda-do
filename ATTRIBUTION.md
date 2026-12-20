# 出典とライセンス（Attribution）

## 漢字の読みバトル「漢字の陣」の語彙データ

`data/words/kanji-yomi.js` は、次のデータを加工して作った派生物です。

| 項目 | 内容 |
| --- | --- |
| 直接の出典 | [Kou-no1/kanken](https://github.com/Kou-no1/kanken) の漢検10〜5級「読み」問題（`data/grades/{10,9,8,7,6,5}/questions/q_yomi.json`、commit 67ff38a） |
| 元の辞書データ | JMdict と KANJIDIC2 |
| 元データの著作権者 | © Electronic Dictionary Research and Development Group（EDRDG）。<https://www.edrdg.org/> |
| 元データのライセンス | [EDRDG ライセンス](https://www.edrdg.org/edrdg/licence.html)（Creative Commons 表示-継承 4.0 国際 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ja) 相当） |
| この派生物のライセンス | **CC BY-SA 4.0**（同じ条件で公開します） |

### 加えた変更

- 漢検の級（10〜5級）ごとに「読み」問題だけを取り出した。
- 級の接頭辞つきの問題ID（例 `g5-yomi-0001`）に統一し、`[ID, 漢字の語, ひらがなの読み]` の短い形式に変換した。
- 小学生に向かない語を除外した（殺人・毒薬・犯罪・暴力・自殺・性表現・飲酒など）。除外の規則と、除外した語の一覧は `scripts/build-kanji-yomi.mjs` に書いてあり、実行すると全件がログに出る。
- 入力エンジンで打てない読み、重複した語を除いた。

読みの内容そのものは元データのままで、先生や制作者による校閲を経たものではありません。

### 再利用するとき

`data/words/kanji-yomi.js` を別の場所で使う、または手を加えて公開する場合は、次を守ってください（CC BY-SA 4.0）。

1. 上の出典（EDRDG と Kou-no1/kanken）を表示する。
2. 変更したことを明記する。
3. 同じ CC BY-SA 4.0 で公開する。

アプリのプログラム本体（`js/` や `style.css` など）はこの条件の対象ではありません。語彙データの派生物だけに適用されます。
有料化や広告を付ける場合は、EDRDG ライセンスの条文を事前に確認してください。

### 表示場所

- `data/words/kanji-yomi.js` の先頭コメント
- このファイル（`ATTRIBUTION.md`）
- 「漢字の陣」の画面の出典表示（`KANJI_BATTLE_DATA.text.credit` の文言を使う）
