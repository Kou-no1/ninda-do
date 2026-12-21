const RewardCelebration = globalThis.RewardCelebration = (() => {
  "use strict";
  let dispose;
  function clear() { dispose?.(); dispose = null; }

  function snapshot(save) {
    return { scrolls: [...save.scrolls], nicknames: [...save.nicknames], dan: save.dan };
  }

  // Only compare actual awards. Practice has no pass threshold of its own.
  function describe(state, summary, save, teacher) {
    const b = state.rewardBattle;
    const o = state.outcome || {};
    if (b?.outcome === "aborted" || o.result === "aborted" || state.aborted) return null;
    if (b?.mode === "keiko" || ["draw","tie"].includes(b?.outcome || o.result))
      return { tone:"calm", art:"tea", seal:"一服", line:"きょうも よく つづけたね！" };
    if (b ? b.outcome !== "won" : o.passed === false) {
      const prev = !teacher && state.previousRecord;
      const gain = prev && Math.round((summary.accuracy - prev.acc) * 100);
      const line = gain > 0 ? `まえより 正確率が ${gain}ポイント アップ！`
        : prev && prev.miss > summary.miss ? `まえより ミスが ${prev.miss-summary.miss}回 へったよ！`
        : "つぎの 一回が ちからに なるよ";
      return { tone:"encourage", art:b ? "target" : "dawn", seal:b ? "修行" : "一歩",
        line:b ? "ひとつずつ、読めることばを ふやそう" : line };
    }
    const before = state.rewardBefore || save;
    const added = (key, list) => teacher ? [] : list.filter(x => save[key].includes(x.id) && !before[key].includes(x.id)).map(x => x.name);
    const scrolls = added("scrolls", JUTSU_DATA);
    const titles = added("nicknames", NICKNAME_DATA);
    const rank = o.rank || (!teacher && before.dan !== save.dan && RANK_DATA.dans.find(x => x.id === save.dan));
    if (!b && !o.passed && !rank && !titles.length && !scrolls.length) return null;
    const art = rank || titles.length ? "crest" : scrolls.length ? "scroll" : "paper";
    const rewards = [rank && `昇段　${rank.label}`, titles.length && "二つ名　"+titles.join("・"),
      scrolls.length && "巻物　"+scrolls.join("・")].filter(Boolean);
    return { tone:"celebrate", art, accent:rank?.mapAccent, scroll:!!scrolls.length, scrollName:scrolls[0],
      seal:b ? "勝利" : o.passed ? "合格" : "獲得",
      line:b ? b.enemyName+"　撃破！" : rewards.join(" ／ ") || state.config.title,
      perfect:!b && o.flawless !== false && summary.correct > 0 && summary.accuracy === 1 && summary.miss === 0 };
  }

  const star = '<path d="M0-22Q1-6 22 0Q6 1 0 22Q-1 6-22 0Q-6-1 0-22" fill="currentColor"/>';
  const crest = `<g stroke="#f8da85" stroke-width="3">
    <path d="M-67-39L49 52l-8 6L-61-24ZM67-39L-49 52l8 6L61-24Z" fill="#fff8d8"/>
    <path d="M-26-51H26L51-25V19L24 45L0 56L-24 45L-51 19V-25Z" fill="url(#rwMetal)"/>
    <path d="M0-46L45 0L0 46L-45 0Z" fill="#182542"/>
    <path d="M-22-19A29 29 0 1 0 26 14A31 31 0 0 1-22-19" fill="#ffe095" stroke="none"/>
    <g transform="translate(8 -8) scale(.76)" color="#fff3bd" stroke="none">${star}</g></g>`;
  const scroll = `<g stroke="#9c6322" stroke-width="2">
    <path fill="url(#rwSheet)" d="M-95-33H95V33H-95Z"/>
    <path stroke="#ac4230" d="M-95-27H95M-95 27H95"/>
    ${[-1,1].map(x=>`<g transform="scale(${x} 1)">
      <rect x="84" y="-47" width="12" height="94" rx="4" fill="#f3bf58"/>
      <rect x="79" y="-38" width="22" height="76" rx="6" fill="#203957"/>
      <path stroke="#f6c665" stroke-width="5" d="M80-29h20M80 29h20"/>
      <path stroke="#bf4426" fill="none" stroke-width="4" d="M77 0h26q20-21 9-20t-9 20q16 6 13 28"/>
</g>`).join("")}
    </g>`;
  function landscape(art, avatar) {
    const moon = art === "target";
    const object = moon ? `<path stroke="#836138" stroke-width="7" d="M-23 45L0-27L23 45"/>
      <circle cy="-6" r="32" fill="#fff1c4" stroke="#597b5d" stroke-width="6"/>
      <circle cy="-6" r="19" fill="none" stroke="#ae7325" stroke-width="4"/><circle cy="-6" r="7" fill="#598261"/>`
      : art === "tea" ? `<path d="M-65 26Q0 52 65 26" fill="#925938"/>
        <path d="M-44-9h51l-8 39h-35Z" fill="#44776b"/><ellipse cx="-19" cy="-9" rx="26" ry="6" fill="#abb64c" stroke="#fff" stroke-width="3"/>
        <path class="rw-steam" d="M-27-19q-9-6 0-12t0-12M-12-19q-9-6 0-12t0-12" stroke="white" stroke-width="4" fill="none"/>
        <path stroke="#986136" stroke-width="4" d="M12 24L60-16"/><circle cx="19" cy="18" r="11" fill="#88ac62"/><circle cx="34" cy="6" r="11" fill="ivory"/><circle cx="49" cy="-6" r="11" fill="#f8a48c"/>`
      : `<g transform="translate(-39 -45) scale(1.18)">${avatar}</g>
        <path stroke="#85552a" d="M-80-49v26"/><rect x="-92" y="-26" width="24" height="33" rx="10" fill="var(--chochin)" stroke="#935a22"/><path stroke="#935a22" stroke-width="4" d="M-88-26h16M-88 7h16"/>`;
    return `<circle r="53" fill="${moon ? "#405780" : "url(#rwSky)"}"/><circle cx="25" cy="-21" r="16" fill="#fff9cf"/>
      <path d="M-139 25Q-68-29 0 19Q68-24 139 25Z" fill="#7eab92" opacity=".7"/>
      <path stroke="#fff9de" d="M-75-10h54m-36-8h24M26 4h59" stroke-width="4" stroke-linecap="round"/>
      <g fill="#427762"><path d="M79 36l9-83h6l-9 83M88-17Q58-13 58-39Q76-37 88-17M88 1Q98-26 125-22Q119-5 88 1M85 12Q61 16 55-5Q78-6 85 12"/></g>
      <g class="rw-object">${object}</g>`;
  }

  function picture(model, avatar) {
    const joy = model.tone === "celebrate";
    const rays = Array.from({length:24},(_,i)=>`<path transform="rotate(${i*15})" d="M0 0L-11-143H11Z"/>`).join("");
    return `<svg aria-hidden="true" class="rw-picture" viewBox="-160 -60 320 120">
      <defs>
        <linearGradient id="rwGlow" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity="0"/><stop offset="1" stop-color="currentColor"/></linearGradient>
        <linearGradient id="rwMetal"><stop stop-color="#915c20"/><stop offset=".47" stop-color="#fff5ad"/><stop offset="1" stop-color="currentColor"/></linearGradient>
        <linearGradient id="rwSheet"><stop stop-color="#e1ac55"/><stop offset=".5" stop-color="#fffbe1"/><stop offset="1" stop-color="#efc883"/></linearGradient>
        <linearGradient id="rwSky" x2="0" y2="1"><stop stop-color="#ed9965"/><stop offset="1" stop-color="#ffe7a7"/></linearGradient>
      </defs>
      ${joy ? `<g class="rw-rays" fill="url(#rwGlow)">${rays}</g>
        <g class="rw-object">${model.scroll ? scroll : ""}
        ${model.art==="crest" ? crest : !model.scroll ? `<g transform="translate(-40 -48) scale(1.2)">${avatar}</g>` : ""}</g>`
        : landscape(model.art,avatar)}
    </svg>`;
  }

  function mount(root, state, summary) {
    clear();
    const save = SaveManager.ensure();
    const model = describe(state, summary, save, SaveManager.isTeacherMode());
    if (!model) return;
    const shell = root.querySelector(".result-modal-shell");
    if (!shell) return;
    const title = shell.querySelector("h2");
    const joy = model.tone === "celebrate";
    const hero = document.createElement("div");
    hero.className = "rw-hero";
    hero.setAttribute("role","status");
    hero.dataset.tone = model.tone;
    hero.dataset.art = model.art;
    hero.dataset.accent = model.accent || "kin";
    hero.innerHTML = picture(model,NinjaGameManager.avatar(save.game?.equipped)) +
      '<div class="rw-copy"><div class="rw-line"></div></div><b class="rw-seal"></b>' +
      (model.perfect ? '<b class="rw-perfect">無傷</b>' : "");
    if (model.art === "scroll") {
      const label = document.createElement("strong");
      label.className = "rw-scroll-name";
      label.setAttribute("aria-hidden","true");
      label.textContent = model.scrollName.replace(/（[^）]*）/g,"");
      hero.append(label);
    }
    if (model.art === "dawn") title.textContent = "つぎの一歩へ";
    hero.querySelector(".rw-copy").prepend(title);
    hero.querySelector(".rw-line").textContent = model.line;
    hero.querySelector(".rw-seal").textContent = model.seal;
    shell.prepend(hero);
    shell.classList.add("rw-shell");
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches || document.body.dataset.reduceMotion === "true") return;
    hero.classList.add("rw-play");
    if (joy) {
      const dust = document.createElement("div");
      dust.className = "rw-dust";
      dust.setAttribute("aria-hidden","true");
      for (let i=0; i<(model.perfect ? 36 : 16); i++) {
        const chip = document.createElement("i");
        chip.style.cssText = `left:${i%2 ? 98-i*0.64 : 2+i*0.64}%;top:${(i*37)%85}%;animation-delay:${420+i*4}ms`;
        dust.append(chip);
      }
      hero.append(dust);
    }
    let silence;
    const timer = setTimeout(() => {
      if (hero.isConnected && !media.matches && document.body.dataset.reduceMotion !== "true")
        silence = AudioManager.reward(joy);
    }, joy ? 420 : 380);
    const finish = () => {
      hero.classList.remove("rw-play");
      hero.querySelector(".rw-dust")?.remove();
    };
    const end = setTimeout(finish, 1580);
    const observer = new MutationObserver(() => { if (document.body.dataset.reduceMotion === "true") clear(); });
    observer.observe(document.body,{attributes:true,attributeFilter:["data-reduce-motion"]});
    media.addEventListener("change",clear);
    dispose = () => {
      observer.disconnect();
      media.removeEventListener("change",clear);
      clearTimeout(timer);
      clearTimeout(end);
      silence?.();
      finish();
    };
  }
  return { snapshot, describe, mount, clear };
})();
