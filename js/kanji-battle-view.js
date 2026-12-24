/* 忍打道・漢字の陣 | Classic script. All rules, input and clocks belong to the runner. */
const KanjiEnemyArt = (() => {
  "use strict";

  // All markup in this section is static. Never interpolate course data into SVG or HTML.
  const ink = "#132634";
  const paper = "#fff2cf";
  const gold = "#efbd62";
  const red = "#c34c34";
  const eyes = `<path d="M125 88l25 8q-13 13-25-8m70 0-25 8q13 13 25-8" fill="${gold}" stroke="none"/>`;
  const scarf = `<path d="M193 116Q230 80 261 105T312 90Q308 133 267 127T210 145L180 136Z" fill="${red}"/>
    <path d="M225 111q41 9 60 4" stroke="${gold}" stroke-width="2" fill="none"/>`;
  const feet = `<path d="M124 169l-6 37-19 10v7h42l19-34 16 34h45v-7l-20-11-6-36Z"/>
    <path d="M119 201l23 6m37 0 23-6" stroke="#719795"/>`;
  const crest = `<path d="M160 140l17 17-17 17-17-17Z" fill="${gold}"/>
    <path d="M160 148l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" stroke="none"/>`;

  function illustration(body) {
    return `<svg viewBox="0 0 320 236" aria-hidden="true" focusable="false">
      <ellipse cx="160" cy="224" rx="88" ry="8" fill="#071522" opacity=".46"/>
      <g fill="${ink}" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">${body}</g>
    </svg>`;
  }

  const art = new Map([
    ["sumi-kozo", illustration(`
      ${scarf}${feet}
      <path d="M69 79Q97 126 70 166l33-7Q105 198 160 198T217 162l38 6-21-38Q224 69 201 58T191 8Q154 37 156 51L130 24l-1 39Q97 60 69 79Z"/>
      <path d="M120 75Q151 49 157 65L129 83ZM91 94l14 8-5 26ZM202 167l-13 17-17 1Z" fill="#52777d" stroke="none"/>
      <path d="M111 130Q147 143 209 122l-6 17q-50 19-89 3Z" fill="${red}"/>
      <path d="M118 92q6-10 23-4m40-2q14-6 21 3" fill="none" stroke="${paper}" stroke-width="5"/>
      <ellipse cx="135" cy="102" rx="6" ry="10" fill="${gold}" stroke="none"/>
      <ellipse cx="187" cy="102" rx="6" ry="10" fill="${gold}" stroke="none"/>
      ${crest}
      <path d="M60 82q-26-14-14-31 18 3 14 31M235 49q-1-28 17-28 6 15-17 28M61 179q9 4 11 17-25-3-11-17Z"/>
    `)],
    ["kamifubuki", illustration(`
      <path d="M129 116 14 53l47 72-20 16 82 13 37 55 44-55 78-17-22-13 46-79-114 71Z" fill="${paper}"/>
      <path d="M24 63l88 65-48-8Zm272-8-79 76 41-12Z" stroke="none" fill="#d85b3d"/>
      <path d="M61 125l63 18 36 66 39-69 61-16M95 101l25 28m104-30-23 31" stroke="#90613b" stroke-width="2" fill="none"/>
      <path d="M109 93l-8-59 49 30 10-49 10 49 49-30-9 59-10 47-40 19-44-22Z" fill="${paper}"/>
      <path d="M160 23v56l22-11 27-24-16 37-33 13-36-14-17-35 31 25Z" fill="${red}" stroke="none"/>
      <path d="M111 81l49 8 50-8-19 34-31 12-33-12Z"/>${eyes}
      <path d="M160 102l15 19-15 29-15-29Z" fill="${gold}"/>
      <path d="M104 135l56 62 58-65-21 67-37-18-40 19Z" fill="${red}"/>${crest}
      <path d="M33 156l19 4-9 26-16-10Zm213-122 16-18 11 12-13 15Z" fill="${paper}" stroke-width="2"/>
      <path d="M247 171l27-14 6 23-26 13ZM61 46l-16-9 8-15 20 8Z" fill="${gold}" stroke-width="2"/>
    `)],
    ["karakuri-fude", illustration(`
      ${feet}
      <g fill="#aa713f"><circle cx="103" cy="132" r="27"/><circle cx="217" cy="132" r="27"/>
      <path d="M91 133l-27 46 23 13 29-46m109-10 33-38 19 16-33 42Z"/>
      <path d="M118 114h84l-5 70h-74Z" fill="#325160"/></g>
      <g fill="${gold}"><circle cx="103" cy="132" r="11"/><circle cx="217" cy="132" r="11"/>
      <path d="M117 170h86v15h-86ZM123 61h74v15h-74Z"/></g>
      <path d="M109 75h102v50H109Z" fill="#af7338"/>
      <path d="M116 83h88v24H116Z"/>${eyes}
      <path d="M140 115h40m-20-45v-5" fill="none" stroke="${gold}"/>
      <path d="M125 60Q110 32 171 6q-9 16 8 23 22 12 16 31Z" fill="${paper}"/>
      <path d="M126 45q4-20 43-38l-2 14 12 16-17-7-8 16-3-13Z"/>
      <g transform="rotate(21 265 100)"><path d="M256 62h17v130h-17Z" fill="${gold}"/>
      <path d="M256 66q-22-21 9-56 27 36 8 56Z" fill="${paper}"/><path d="M252 39l12-27 13 25-12-5-9 13Z"/>
      <path d="M254 62h21v13h-21Z" fill="${red}"/></g>
      <circle cx="266" cy="108" r="14"/><circle cx="73" cy="188" r="16"/>${crest}
    `)],
    ["oo-suzuri", illustration(`
      ${feet}
      <path d="M98 109 61 73 20 148l54-11-27 40 75-16m101-51 36-37 41 75-54-11 27 40-75-16Z" fill="#2e4a56"/>
      <rect x="84" y="24" width="152" height="170" rx="26" fill="#405966"/>
      <rect x="96" y="36" width="128" height="144" rx="18" stroke="#94b5ad" fill="#1b333e"/>
      <path d="M106 63q0-20 18-20h72q18 0 18 20l-2 10q-28-9-52-2t-54 2Z"/>
      <path d="M115 56q19-8 38-4" fill="none" stroke="#688992"/>
      <path d="M107 81l53 12 53-12-10 36h-86Z"/>${eyes}
      <path d="M88 69Q55 44 73 10q7 23 32 27Zm144 0q33-25 15-59-7 23-32 27Z" fill="${gold}"/>
      <path d="M70 123Q160 157 250 123l-3 24q-87 30-174 0Z" fill="${red}"/>
      <path d="M105 139q55 17 110 0" stroke="${gold}" fill="none"/>${crest}
      <g fill="#57737a"><rect x="43" y="141" width="51" height="48" rx="11"/><rect x="226" y="141" width="51" height="48" rx="11"/></g>
      <path d="M56 151v16m13-16v16m12-16v16m158-16v16m13-16v16m12-16v16" fill="none"/>
    `)],
    ["kuro-byobu", illustration(`
      ${feet}
      <path d="M28 31L90 46 160 18 230 46 292 31V181L230 199 160 176 90 199 28 181Z" stroke="${gold}" fill="#172033"/>
      <path d="M90 46V198M230 46V198M160 18V176" stroke="#a57940"/>
      <circle cx="160" cy="94" r="48" fill="${gold}"/>
      <path d="M29 159L82 101 109 131 158 67 231 146 265 115 291 153V175L230 190 160 166 90 191 28 173Z" fill="#324b56"/>
      <path d="M83 97Q160 132 237 97L199 158 160 173 121 158Z"/>
      <path d="M116 119l34 11-5 5-18-3m77-13-34 11 5 5 18-3" fill="${red}" stroke="${gold}"/>${crest}
    `)],
    ["yoto-kagura", illustration(`
      ${scarf}${feet}
      <path d="M82 202L122 108H198L238 202L160 182Z" fill="#793250" stroke="${gold}"/>
      <path d="M112 38L160 57 208 38 193 112 160 140 127 112Z" fill="${paper}"/>${eyes}
      <path d="M138 71L160 32 182 71 160 56Z" fill="${red}"/>
      <path d="M54 205L251 52Q278 30 279 8Q296 48 231 99L74 219Z" fill="#cee7ea"/>
      <path d="M80 151L131 215M40 231L104 184" stroke="${gold}" stroke-width="13"/>${crest}
    `)],
    ["shikkoku-tengu", illustration(`
      <path d="M150 123Q47 94 12 13Q2 74 56 121L21 106 78 164 51 158 121 208H199L269 158 242 164 299 106 264 121Q318 74 308 13Q273 94 170 123Z" fill="#25233c" stroke="#b29677"/>
      ${feet}<path d="M104 156L128 93H192L216 156 160 196Z" fill="#44345b"/>
      <path d="M104 65L160 41 216 65 195 123 160 142 125 123Z" fill="${red}"/>${eyes}
      <path d="M154 102L88 127 167 119Z" fill="#ed6b44"/>
      <path d="M119 54L141 12H179L201 54Z" stroke="${gold}"/>${crest}
    `)],
    ["kanji-daimaou", illustration(`
      <circle cx="160" cy="113" r="103" fill="#592742" stroke="${gold}" stroke-width="7"/>
      ${feet}<path d="M37 173L64 104 101 92 160 122 219 92 256 104 283 173 237 196 198 178 160 210 122 178 83 196Z" fill="#32445b" stroke="${gold}"/>
      <path d="M123 87Q56 82 65 9Q89 56 145 47H175Q231 56 255 9Q264 82 197 87Z" fill="${gold}"/>
      <path d="M90 71L130 56 160 13 190 56 230 71 204 137 160 158 116 137Z"/>
      ${eyes}<path d="M130 113L146 138 155 121H165L174 138 190 113" fill="${paper}"/>
      <path d="M50 162L89 140M58 178L97 156M270 162L231 140M262 178L223 156" stroke="${gold}"/>${crest}
    `)],
    ["keiko-dummy", illustration(`
      <path d="M148 73h24v132h-24Z" fill="#9d693d"/>
      <path d="M107 203h106l22 17H85Z" fill="#c08449"/>
      <path d="M47 94h226v23H47Z" fill="#c89560"/>
      <path d="M56 101h41m127 9h37M119 211h62" fill="none" stroke="#875636" stroke-width="2"/>
      <circle cx="160" cy="91" r="77" fill="#d7a05d"/>
      <circle cx="160" cy="91" r="65" fill="${paper}"/>
      <circle cx="160" cy="91" r="47" fill="${red}" stroke="none"/>
      <circle cx="160" cy="91" r="30" fill="${paper}" stroke="none"/>
      <circle cx="160" cy="91" r="13" fill="${red}" stroke="none"/>
      <path d="M135 161q64-19 98 18l-25-3 2 16-34-19-43 3Z" fill="#43736c"/>
    `)]
  ]);

  const feathers = ["#e85445","#f89732","#ffd651","#58ba84","#399bc7","#6565bc","#b272bd"]
    .map((color,i)=>`<path transform="rotate(${i*12} 160 120)" fill="${color}" d="M160 120Q67 121 7 41Q130 62 160 120Z"/>`).join("");
  art.set("niji-hoo",`<svg viewBox="0 0 320 236" aria-hidden="true" stroke="#824124" stroke-width="2">
    <circle cx="160" cy="112" r="94" fill="#ffdc76" stroke="#fff0ab" stroke-width="6"/>
    <g transform="translate(0 60) scale(1 .65)">${feathers}<g transform="translate(320 0) scale(-1 1)">${feathers}</g></g>
    <path fill="#ce4027" d="M122 106Q162 164 165 75L145 39L170 52L190 29L184 62L211 77L182 83Q217 149 160 166Q104 205 208 227Q84 224 133 159Z"/>
    <path fill="#ffdf6d" d="M160 103Q181 161 137 173L160 131L113 102L151 111Z M181 72L212 77L180 85Z"/>
    <circle cx="175" cy="68" r="5" fill="#132634" stroke="white"/></svg>`);
  return id => art.get(id);
})();

const KanjiBattleView = (() => {
  "use strict";
  const fox = `
    <svg viewBox="0 0 320 236" class="fox" aria-hidden="true" focusable="false">
    <defs>
     <linearGradient id="kb-mask" x2=".35" y2="1"><stop stop-color="#fffbea"/><stop offset=".73" stop-color="#f4ead4"/><stop offset="1" stop-color="#d1b997"/></linearGradient>
     <linearGradient id="kb-robe" x2=".3" y2="1"><stop stop-color="#253849"/><stop offset="1" stop-color="#101b27"/></linearGradient>
     <linearGradient id="kb-fold" x2="0" y2="1"><stop stop-color="#ff9e59"/><stop offset=".35" stop-color="#c55431"/><stop offset="1" stop-color="#8b372c"/></linearGradient>
     <g id="kb-ear">
      <path fill="url(#kb-mask)" d="M115 75Q94 45 99 8Q126 15 148 49Z" stroke="#172631" stroke-width="4"/>
      <path fill="#b0442b" d="M118 65Q104 45 106 21Q124 33 135 48Z"/>
      <path fill="#e2a34a" d="M119 57Q111 42 111 33L129 51Z"/>
     </g>
     <g id="kb-eye">
      <path fill="#b8442e" d="M106 69L129 79 118 77 136 90 121 85 109 77ZM113 104L135 98 117 110ZM122 114L136 106 127 117Z"/>
      <path fill="#152630" d="M114 82Q125 84 134 88L148 98Q126 100 114 82Z"/>
      <path fill="#e6ad52" d="M126 88L141 95Q133 96 126 88Z"/>
      <path fill="#9f412d" d="M116 64Q133 61 135 73Q125 72 116 64Z"/>
     </g>
     <g id="kb-sleeve" stroke="#101c28" stroke-width="4" stroke-linejoin="round">
      <path fill="#2c4355" d="M126 125L100 135Q96 155 74 173L88 169 78 182Q107 191 129 178L140 152Z"/>
      <path fill="#152735" d="M107 142L99 166 83 178 120 184 130 172Z" stroke="none"/>
      <path d="M85 177L99 181 115 179M96 164L108 147" fill="none" stroke="#d5ae6a" stroke-width="2"/>
     </g>
    </defs>
    <ellipse cx="160" cy="225" rx="90" ry="7" fill="#081720" opacity=".47"/>
    <g stroke-linecap="round" stroke-linejoin="round">
     <path d="M136 134Q105 88 77 109Q35 133 4 96Q9 125 31 137L16 137Q40 157 74 140Q113 120 132 157Z" stroke="#662e27" stroke-width="2" fill="url(#kb-fold)"/>
     <path d="M117 120Q88 101 64 124Q44 136 17 117Q44 144 76 123Q89 116 117 120Z" fill="#f2a957"/>
     <path d="M186 152Q217 102 243 124Q277 144 310 114L299 138 310 137Q291 159 260 150Q223 135 198 177Z" fill="url(#kb-fold)" stroke="#682b21" stroke-width="2"/>
     <path d="M232 127Q278 151 302 127Q283 151 254 142Z" fill="#e69b46"/>
     <g stroke="#0e1b29" stroke-width="4">
      <path fill="#142433" d="M132 177L112 200 111 212 95 219 95 224 135 224 145 208 162 195 179 207 190 224 222 224 225 218 210 211 208 202 182 173Z"/>
      <path fill="#2b4254" d="M127 170L105 194 139 209 161 188 177 211 209 192 190 168Z"/>
      <path fill="url(#kb-robe)" d="M126 121L108 156 120 181 197 185 211 144 188 121Z"/>
     </g>
     <path d="M114 208L134 215M205 208L187 215M119 201L131 179M201 195L183 181M138 194L145 181" fill="none" stroke="#66828a" stroke-width="2.5"/>
     <use href="#kb-sleeve"/><use href="#kb-sleeve" transform="translate(320) scale(-1 1)"/>
     <path d="M134 135L160 164 187 133 194 135 165 172 153 172 126 137Z" fill="#c5944e"/>
     <path d="M120 169L155 173 198 168 197 181 159 187 122 181Z" fill="#aa452b" stroke="#111d29" stroke-width="3"/>
     <path d="M119 173L160 178 198 173" stroke="#e2a354" stroke-width="2" fill="none"/>
     <path d="M160 165L173 178 160 191 147 178Z" fill="#152630" stroke="#efc975" stroke-width="2"/>
     <path d="M160 171L162 176 168 178 162 180 160 185 158 180 152 178 158 176Z" fill="#efc975"/>
     <path d="M103 108Q92 47 143 29Q204 11 219 78L216 128 202 135 188 119 123 131Z" fill="url(#kb-robe)" stroke="#122230" stroke-width="5"/>
     <path d="M105 113Q128 124 162 120L210 110 216 125 192 146 154 154 114 140Z" fill="url(#kb-fold)" stroke="#542c27" stroke-width="3"/>
     <path d="M119 134Q171 156 209 119M163 149L195 139" stroke="#f4ac57" stroke-width="2.5" fill="none"/>
     <use href="#kb-ear"/><use href="#kb-ear" transform="translate(320) scale(-1 1)"/>
     <path d="M105 65L135 39Q160 32 185 39L215 65 212 88 220 104 205 102 204 111 185 118 168 132 152 132 135 118 116 111 115 102 100 104 108 88Z" fill="url(#kb-mask)" stroke="#192832" stroke-width="3"/>
     <path d="M108 78L109 65 137 42 158 39 141 50ZM196 54L213 68 210 90 216 101 204 99 199 107 182 115 162 130 175 108Z" fill="#d6c2a5"/>
     <use href="#kb-eye"/><use href="#kb-eye" transform="translate(320) scale(-1 1)"/>
     <path d="M141 53L155 74 160 94 165 74 179 53 164 65 160 58 156 65Z" fill="#bb4b2e"/>
     <path d="M154 47Q149 56 160 56Q166 56 169 49Q166 65 154 60Q145 55 154 47Z" fill="#ce9138"/>
     <path d="M151 109Q160 105 169 109L160 116Z" fill="#26313b"/>
     <path d="M160 115V118Q154 123 147 117M160 118Q166 122 173 117" stroke="#40322a" stroke-width="2.3" fill="none"/>
     <path d="M102 94V117M218 94V117" stroke="#efc46e" stroke-width="2"/>
     <circle cx="102" cy="114" r="4" fill="#ffdc86"/><circle cx="218" cy="114" r="4" fill="#ffdc86"/>
     <path d="M102 118L96 132 105 135ZM218 118L224 132 215 135Z" fill="#f5b74f"/>
    </g>
    </svg>
  `;

  const markup = `
    <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="kb-shield" viewBox="0 0 24 24"><path d="M12 2 21 6 20 14Q18 19 12 22 6 19 4 14L3 6Z"/><path d="M8 11H16M12 7V15"/></symbol>
    <symbol id="kb-time" viewBox="0 0 24 24"><path d="M4 3H20M4 21H20M6 3C6 12 18 12 18 21M18 3C18 12 6 12 6 21M9 7H15M9 18H15"/></symbol>
    <symbol id="kb-hit" viewBox="0 0 24 24"><path d="M4 20 10 14M5 11 13 19M8 14 17 4 21 3 20 7 11 16"/></symbol>
    <symbol id="kb-bulb" viewBox="0 0 24 24"><path d="M9 18H15M10 21H14M9 15C9 12 5 12 5 8A7 7 0 0 1 19 8C19 12 15 12 15 15Z"/></symbol>
    <symbol id="kb-star" viewBox="0 0 24 24"><path d="M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="2" fill="var(--yoru-deep)" stroke="none"/></symbol>
    </defs></svg>
     <header class="kb-header">
      <div class="titleGroup">
       <svg class="mark" aria-hidden="true"><use href="#wood-mark"/></svg>
       <div class="stage">
        <div class="kb-stage-meta">
         <small id="kb-mode"></small>
         <small id="kb-remaining" role="timer" aria-live="off" hidden>のこり <b id="kb-duration"></b></small>
        </div>
        <h1 id="kb-trainingTitle"></h1>
       </div>
      </div>
      <small id="kb-teacher" hidden>先生モード</small>
      <div class="stat-line" id="kb-trainingStats">
       <div class="player" id="kb-player" hidden><span class="statLabel"><svg class="icon" aria-hidden="true"><use href="#kb-shield"/></svg>自分の HP</span>
        <div class="hpRow"><div class="track hpP" role="meter" aria-label="自分のHP" aria-valuemin="0"><div id="kb-pBar"></div></div>
        <b id="kb-php"></b><span class="of" id="kb-pMax"></span></div>
       </div>
       <div><span class="statLabel">スコア</span><b id="kb-score"></b></div>
       <div class="combo"><span class="statLabel"><svg class="icon" aria-hidden="true"><use href="#kb-star"/></svg>れんげき</span><b id="kb-combo"></b></div>
      </div>
     </header>
      <section class="kb-stage" aria-label="相手">
       <div class="field" aria-hidden="true">
        <div class="scenery" id="kb-scene">
         <svg class="print" viewBox="0 0 1440 420" preserveAspectRatio="xMidYMid slice"><use href="#wood-print"/></svg>
         <div class="aura" id="kb-aura"></div>
         <div class="embers" id="kb-embers"></div>
         <div class="enemy" id="kb-actor"></div>
        </div>
        <div id="kb-fx"></div><div id="kb-comboFx"></div><div id="kb-edge"></div>
       </div>
       <div id="kb-guideMount" class="guide-area"></div>
       <div class="gauges" id="kb-gauges">
        <div class="vital">
         <div class="label"><svg class="icon" aria-hidden="true"><use href="#kb-hit"/></svg><b id="kb-enemyName"></b><span>HP <strong id="kb-ehp"></strong><span id="kb-eMax"></span></span></div>
         <div class="track hpE" role="meter" aria-label="相手のHP" aria-valuemin="0"><div id="kb-eBar"></div></div>
        </div>
        <div class="timer" id="kb-clock" hidden>
         <div class="label"><svg class="icon" aria-hidden="true"><use href="#kb-time"/></svg><b id="kb-countLabel">こうげきまで</b><span id="kb-timeText"><strong id="kb-secs"></strong> 秒</span></div>
         <div class="track timeBar" role="meter" aria-label="こうげきまでの残り時間" aria-valuemin="0"><div id="kb-remain"></div></div>
        </div>
       </div>
      </section>
      <section class="task" aria-label="漢字の読みをローマ字で打とう">
       <div class="prompt-kana" id="kb-promptKana">
        <span id="kb-kanji" class="prompt-kanji"></span>
        <span id="kb-kana" class="prompt-progress"></span>
       </div>
       <div class="romaji-guide" id="kb-romajiGuide"><span class="typed" id="kb-typed"></span><span id="kb-caret"></span><span class="rest" id="kb-rest"></span></div>
       <div class="hints"><span id="kb-hintText" role="status"></span>
        <button type="button" id="kb-hint" disabled><svg class="icon" aria-hidden="true"><use href="#kb-bulb"/></svg><span id="kb-hintLabel">ヒント</span></button>
       </div>
      </section>
     <div class="sr" role="status" id="kb-status"></div>
  `;

  let host, screen, nodes, actions, motionQuery;
  let runId, enemyId, questionId, lastSeq, artId, guideKey;
  let ready, hintOpen, keiko, clockHidden, reduced, suppress, defeated;
  let lastMiss, lastHit;
  const animations = new Set();
  const timers = new Set();

  function text(node, value) {
    const next = String(value ?? "");
    if (node.textContent !== next) node.textContent = next;
  }

  function attr(node, key, value) {
    if (node.getAttribute(key) !== String(value)) node.setAttribute(key, String(value));
  }

  function hide(node, value) {
    if (node.hidden !== value) node.hidden = value;
  }

  function hintClick() {
    if (ready && !nodes.hint.disabled) actions?.onHintChange?.(!hintOpen);
  }

  function clearEffects() {
    for (const animation of animations) {
      animation.onfinish = animation.oncancel = null;
      animation.cancel();
    }
    animations.clear();
    for (const id of timers) clearTimeout(id);
    timers.clear();
    nodes.fx.replaceChildren();
    nodes.romajiGuide.classList.remove("kb-missed");
    nodes.actor.hidden = defeated;
  }

  function syncMotion() {
    const next = Boolean(reduced || motionQuery?.matches);
    if (suppress === next) return;
    suppress = next;
    host.classList.toggle("kb-still", suppress);
    if (suppress) clearEffects();
  }

  function mount(rootElement, handlers) {
    const root = rootElement?.closest?.("#S2") || rootElement?.querySelector("#S2");
    const target = root?.querySelector("#battleMount");
    if (!target) throw new Error("KanjiBattleView requires #S2 > .dojo > #battleMount");
    if (host === target) {
      actions = handlers;
      return;
    }
    unmount();
    screen = root;
    host = target;
    actions = handlers;
    screen.classList.add("battle-mode");
    host.innerHTML = markup;
    nodes = Object.create(null);
    host.querySelectorAll('[id^="kb-"]').forEach(el => { nodes[el.id.slice(3)] = el; });
    for (const [x,y] of [[42,30],[38,61],[60,27],[63,62],[36,39],[59,75],[41,85],[55,16]]) {
      const dot = document.createElement("i");
      dot.style.left = x + "%";
      dot.style.top = y + "%";
      nodes.embers.append(dot);
    }
    nodes.hint.addEventListener("click", hintClick);
    motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    motionQuery?.addEventListener?.("change", syncMotion);
    reduced = false;
    syncMotion();
    host.hidden = false;
  }

  function meter(bar, value, max) {
    const capacity = Math.max(1, Number(max) || 1);
    const amount = Math.min(capacity, Math.max(0, Number(value) || 0));
    const fraction = String(Math.round(amount / capacity * 10000) / 10000);
    if (bar.style.getPropertyValue("--kb-fill") !== fraction) bar.style.setProperty("--kb-fill", fraction);
    attr(bar.parentElement, "aria-valuemax", capacity);
    attr(bar.parentElement, "aria-valuenow", amount);
  }

  // The runner owns both clocks. The session timer never drives the attack meter.
  function renderRemaining(value) {
    const hidden = keiko || !Number.isFinite(value);
    hide(nodes.remaining, hidden);
    if (hidden) {
      text(nodes.duration, "");
      return;
    }
    const seconds = Math.max(0, Math.ceil(value));
    text(nodes.duration, Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"));
  }

  function renderClock(clock = {}) {
    if (!ready || (clock.runId != null && clock.runId !== runId) ||
        (clock.enemyId != null && clock.enemyId !== enemyId)) return;
    if ("remainingSeconds" in clock) renderRemaining(clock.remainingSeconds);
    const hidden = keiko || (clock.hidden ?? clockHidden ?? false);
    if (hidden !== clockHidden) {
      clockHidden = hidden;
      hide(nodes.clock, hidden);
      hide(nodes.player, hidden);
      nodes.gauges.classList.toggle("kb-calm", hidden);
      if (hidden) {
        nodes.clock.classList.remove("urgent");
        text(nodes.countLabel, "こうげきまで");
        text(nodes.status, "");
      }
    }
    if (hidden || clock.attackRemainingMs == null) return;
    const left = Math.max(0, clock.attackRemainingMs || 0);
    const seconds = Math.ceil(left / 1000);
    const warning = Boolean(clock.attackWarning);
    text(nodes.secs, seconds);
    meter(nodes.remain, left, clock.attackIntervalMs);
    attr(nodes.remain.parentElement, "aria-valuetext", seconds + "秒");
    if (nodes.clock.classList.contains("urgent") !== warning) {
      nodes.clock.classList.toggle("urgent", warning);
      text(nodes.countLabel, warning ? "もうすぐ！" : "こうげきまで");
      text(nodes.status, warning ? "もうすぐこうげき" : "");
    }
  }

  function renderPrompt(prompt, hint, guide) {
    const n = nodes;
    const units = prompt.kanaUnits || [];
    const index = prompt.isDone ? units.length : prompt.unitIndex || 0;
    hintOpen = Boolean(hint.hintOpen);
    text(n.kanji, prompt.currentKanji);
    n.kanji.classList.toggle("kb-long", Array.from(prompt.currentKanji || "").length > 4);

    // Undisclosed units have no text node, ruby, data attribute or accessible name.
    while (n.kana.childElementCount > units.length) n.kana.lastChild.remove();
    units.forEach((unit, i) => {
      let cell = n.kana.children[i];
      if (!cell) {
        cell = document.createElement("span");
        n.kana.append(cell);
      }
      attr(cell, "class", "unit " + (i < index ? "done" : i === index ? "current" : "pending"));
      text(cell, i < index || hintOpen ? (unit?.kana ?? unit) : "");
    });
    const typed = prompt.typedRomaji || "";
    text(n.typed, (typed.length > 8 ? "…" : "") + typed.slice(-8));
    hide(n.caret, Boolean(prompt.isDone));
    const rest = hintOpen && !prompt.isDone ? prompt.remainingRomaji || "" : "";
    const visible = rest.slice(0, 20) + (rest.length > 20 ? "…" : "");
    if (n.rest.textContent !== visible) {
      n.rest.replaceChildren();
      if (visible) {
        const next = document.createElement("em");
        next.textContent = visible[0];
        n.rest.append(next, visible.slice(1));
      }
    }
    const rescue = !!guide.rescue && !prompt.isDone;
    const disabled = !hint.canHint || !!prompt.isDone;
    if (n.hint.disabled !== disabled) n.hint.disabled = disabled;
    attr(n.hint, "aria-pressed", hintOpen);
    text(n.hintLabel, hintOpen ? "かくす" : "ヒント");
    const notice = String(hint.notice || "");
    const disclosesAnswer = !hintOpen && !prompt.isDone && (
      (prompt.reading && notice.includes(prompt.reading)) ||
      (prompt.remainingRomaji && notice.toLowerCase().includes(prompt.remainingRomaji.toLowerCase()))
    );
    text(n.hintText, (!disclosesAnswer && notice) || (rescue ? "光っているキーをうってみよう" :
      prompt.isDone ? "読みきった！" : "読みをローマ字でうとう"));

    const opts = {
      guideLevel: guide.guideLevel || 0,
      expectedKeys: guide.expectedKeys || [],
      rescue,
      fingerSymbols: !!guide.fingerSymbols
    };
    const key = rescue ? JSON.stringify(opts) : "";
    if (guideKey !== key) {
      if (rescue) GuideRenderer.render(n.guideMount, opts);
      else if (n.guideMount.firstChild) n.guideMount.replaceChildren();
      guideKey = key;
    }
  }

  function stars(count) {
    const total = Math.max(0, Math.min(5, Math.floor(count || 0)));
    const stack = nodes.comboFx;
    while (stack.childElementCount > total) stack.lastChild.remove();
    while (stack.childElementCount < total) {
      const star = nodes.trainingStats.querySelector(".combo svg");
      stack.append(star.cloneNode(true));
    }
  }

  function render(props) {
    if (!host || !props) return;
    const { hud, enemy, prompt, hint, guide, comboFx = {}, clock = {} } = props;
    const newRun = !ready || runId !== props.runId;
    const newEnemy = newRun || enemyId !== enemy.enemyId;
    if (newRun) {
      lastSeq = -Infinity;
      runId = props.runId;
      clockHidden = undefined;
    }
    if (newEnemy) {
      defeated = false;
      clearEffects();
      lastMiss = lastHit = -Infinity;
      enemyId = enemy.enemyId;
      text(nodes.status, "");
    }
    questionId = prompt.questionId;
    ready = true;
    keiko = props.mode === "keiko";
    attr(host, "data-battle-state", props.battleState ?? "");
    reduced = Boolean(props.reducedMotion);
    syncMotion();
    const n = nodes;
    if (artId !== enemy.artId || !n.actor.firstChild) {
      n.actor.innerHTML = KanjiEnemyArt(enemy.artId) || fox;
      artId = enemy.artId;
      // Keep the SVG until the local artwork actually loads. Effects target the parent.
      if (artId !== "niji-hoo" && KanjiEnemyArt(artId)) {
        const picture = document.createElement("img");
        picture.alt = "";
        picture.draggable = false;
        picture.onload = () => {
          if (picture.parentNode === n.actor) n.actor.replaceChildren(picture);
        };
        picture.onerror = () => picture.remove();
        n.actor.append(picture);
        picture.src = "assets/enemies/" + artId + ".webp";
      }
    }
    text(n.mode, keiko ? "けいこ" : "実戦");
    text(n.trainingTitle, hud.stageName || "漢字の陣");
    hide(n.teacher, !props.teacherMode);
    text(n.php, hud.playerHp);
    text(n.pMax, "/ " + hud.playerMaxHp);
    meter(n.pBar, hud.playerHp, hud.playerMaxHp);
    text(n.score, Number(hud.score || 0).toLocaleString("ja-JP"));
    text(n.combo, hud.combo >= 5 ? hud.combo : "—");
    text(n.enemyName, enemy.enemyName || hud.enemyName);
    text(n.ehp, enemy.enemyHp);
    text(n.eMax, " / " + enemy.enemyMaxHp);
    meter(n.eBar, enemy.enemyHp, enemy.enemyMaxHp);
    attr(host, "data-tier", comboFx.comboTier || 0);
    stars(comboFx.shurikenCount);
    renderClock({ ...clock, hidden: clock.hidden === true, remainingSeconds: hud.remainingSeconds });
    renderPrompt(prompt, hint, guide);
  }

  function after(ms, callback) {
    const id = setTimeout(() => {
      timers.delete(id);
      callback();
    }, ms);
    timers.add(id);
  }

  // Only cosmetic timing is owned by this view. No completion callback advances play.
  function animate(el, frames, duration, cleanup, easing = "ease-out") {
    if (suppress || !el.animate) {
      cleanup?.();
      return;
    }
    const animation = el.animate(frames, { duration, easing });
    animations.add(animation);
    animation.onfinish = animation.oncancel = () => {
      if (animations.delete(animation)) cleanup?.();
    };
  }

  function effect(name) {
    const el = document.createElement("span");
    el.className = name;
    nodes.fx.append(el);
    return el;
  }

  function slash(big, seq) {
    if (suppress || (!big && nodes.fx.querySelectorAll(".single").length >= 3)) return;
    const cut = effect(big ? "cut" : "cut single");
    const angle = big ? -28 : seq % 2 ? 27 : -27;
    const base = "translate(-50%,-50%) rotate(" + angle + "deg) ";
    animate(cut, [
      { transform: base + "scaleX(.1)", opacity: .5 },
      { transform: base + "scaleX(1)", opacity: 1, offset: .34 },
      { transform: base + "scaleX(1.08)", opacity: 0 }
    ], big ? 165 : 90, () => cut.remove());
    for (let i = 0; i < (big ? 10 : 3); i++) {
      const spark = effect("spark");
      const turn = "rotate(" + (big ? i * 36 + 10 : i * 126 + angle) + "deg) ";
      const distance = (big ? 78 : 37) + i % 3 * 16;
      animate(spark, [
        { transform: turn + "translateX(13px) scale(.6)" },
        { transform: turn + "translateX(" + distance + "px)", opacity: 1, offset: .6 },
        { transform: turn + "translateX(" + (distance + 11) + "px) scale(.25)", opacity: 0 }
      ], big ? 220 : 110, () => spark.remove());
    }
  }

  function shake(amount, ms, stop = 0) {
    const frames = [0, -1, 1, -.55, .4, 0].map((v, i) => ({
      transform: "translateX(" + amount * v + "px) scale(1.01)",
      offset: (stop + i * ms / 5) / (stop + ms)
    }));
    if (stop) frames.unshift({ ...frames[0], offset: 0 });
    animate(nodes.scene, frames, stop + ms, null, "linear");
  }

  function wordHit(event) {
    defeated = Boolean(event.defeated);
    slash(true, event.seq);
    shake(3, 90, 48);
    const actor = nodes.actor;
    // Hold the enemy for 48ms, then recoil, then dissolve on a lethal hit.
    const duration = defeated ? 398 : 158;
    const frames = [
      { transform: "translateY(0)", opacity: 1, offset: 0 },
      { transform: "translateY(0)", opacity: 1, offset: 48 / duration },
      { transform: "translateY(-5px)", offset: 92 / duration },
      { transform: "translateY(0)", opacity: 1, offset: 158 / duration }
    ];
    if (defeated) frames.push({ transform: "translateY(10px)", opacity: 0 });
    animate(actor, frames, duration, () => { actor.hidden = defeated; }, "linear");
    const damage = event.damage;
    text(nodes.status, defeated ? "相手をたおした！" :
      damage > 0 ? "相手に" + damage + "ダメージ" : "読みきった！");
    if (!(damage > 0)) return;
    const old = nodes.fx.querySelectorAll(".damage");
    if (old.length >= 2) old[0].remove();
    const popup = effect("damage");
    text(popup, "−" + damage);
    if (old.length) popup.classList.add("kb-other");
    if (suppress || !popup.animate) after(460, () => popup.remove());
    else animate(popup, [
      { transform: "translateY(7px) scale(.9)" },
      { transform: "translateY(-6px) scale(1.06)", offset: .22 },
      { transform: "translateY(-23px)", opacity: 1, offset: .74 },
      { transform: "translateY(-31px)", opacity: 0 }
    ], 460, () => popup.remove());
  }

  function play(event) {
    if (!ready || !event || event.runId !== runId || !Number.isFinite(event.seq) ||
        event.seq <= lastSeq || (event.enemyId != null && event.enemyId !== enemyId) ||
        (event.questionId != null && event.questionId !== questionId)) return;
    lastSeq = event.seq;
    switch (event.type) {
      case "keyHit":
        slash(false, event.seq);
        break;
      case "wordHit":
        wordHit(event);
        break;
      case "comboStep": {
        if (event.shurikenCount != null) stars(event.shurikenCount);
        animate(nodes.aura, [{ transform: "scale(.7)" }, { transform: "scale(1.28)", opacity: 1 },
          { transform: "scale(1)" }], 260);
        const star = nodes.comboFx.lastElementChild;
        if (star) animate(star, [{ transform: "rotate(-110deg) scale(.25)" },
          { transform: "rotate(0deg) scale(1)" }], 200);
        break;
      }
      case "miss": {
        const now = performance.now();
        if (now - lastMiss < 350) break;
        lastMiss = now;
        if (suppress) {
          const line = nodes.romajiGuide;
          line.classList.add("kb-missed");
          after(320, () => line.classList.remove("kb-missed"));
        } else animate(nodes.romajiGuide, [{ boxShadow: "inset 0 -3px var(--shu)" },
          { boxShadow: "inset 0 -3px transparent" }], 180);
        break;
      }
      case "playerHit": {
        if (clockHidden) break;
        text(nodes.status, event.damage > 0 ? "自分のHPが" + event.damage + "へった" : "こうげきを受けた");
        const now = performance.now();
        if (now - lastHit < 350) break;
        lastHit = now;
        animate(nodes.edge, [{ opacity: 0 }, { opacity: .58, offset: .22 }, { opacity: 0 }], 160);
        shake(4, 140);
        break;
      }
    }
  }

  function unmount() {
    if (!host) return;
    ready = false;
    clearEffects();
    motionQuery?.removeEventListener?.("change", syncMotion);
    nodes.hint.removeEventListener("click", hintClick);
    host.replaceChildren();
    host.hidden = true;
    host.classList.remove("kb-still");
    host.removeAttribute("data-tier");
    host.removeAttribute("data-battle-state");
    screen.classList.remove("battle-mode");
    host = screen = actions = nodes = motionQuery = null;
    runId = enemyId = questionId = artId = guideKey = suppress = undefined;
  }

  return { mount, render, renderClock, play, unmount };
})();

// Match the other classic-script renderers for callers that use globalThis.
globalThis.KanjiBattleView = KanjiBattleView;
