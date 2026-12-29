{
  const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
  // Lucide icon paths (ISC licence)
  const ICONS = {
    home: '<path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>', social: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.500 6.500h.01"/>',
    ads: '<path d="m3 11 18-5v12L3 14z"/><path d="M11.600 16.800a3 3 0 1 1-5.800-1.600"/>', people: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M16 3.100a4 4 0 0 1 0 7.800M22 21v-2a4 4 0 0 0-3-3.900"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.300-4.300"/>', spark: '<path d="M12 3l1.900 5.800a2 2 0 0 0 1.300 1.300L21 12l-5.800 1.900a2 2 0 0 0-1.300 1.300L12 21l-1.900-5.800a2 2 0 0 0-1.300-1.300L3 12l5.800-1.900a2 2 0 0 0 1.300-1.300z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>', shield: '<path d="M20 13c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6c3 0 6-1.500 8-4 2 2.500 5 4 8 4z"/><path d="m9 12 2 2 4-4"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.700 12.400a2 2 0 0 0 2 1.600h9.700a2 2 0 0 0 2-1.600L22 7H5.100"/>', go: '<path d="m9 6 6 6-6 6"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
    up: '<path d="M22 7 13.500 15.500l-5-5L2 17M16 7h6v6"/>', down: '<path d="m22 17-8.500-8.500-5 5L2 7M16 17h6v-6"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>', quote: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'
  };
  $("#defs").innerHTML = Object.entries(ICONS).map(([k, v]) => `<symbol id="${k}" viewBox="0 0 24 24">${v}</symbol>`).join("");
  const ic = (n) => `<svg aria-hidden="true"><use href="#${n}"/></svg>`;
  const img = (f) => `img/${f}.jpg`;
  const packshot = (f) => /^(amazon|bigbasket|zepto|blinkit)/.test(f);
  const of = (c, s) => Object.keys(ITEMS).filter((k) => ITEMS[k].c === c && (!s || ITEMS[k].s === s));
  const name = (c) => SCREENS.find((x) => x.id === c).n;

  const KEY = "schbang-intel-proto-status";
  let status = {};
  try { status = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(status)); } catch {} };
  let cur, open = null, list = [], whose = "all", all = {}, back = null;

  const bar = (r, max, y) => r ? `<div class="bar${y ? " y" : ""}"><span title="${r[0]}">${r[0]}</span><div class="tr"><i style="width:${r[2] ? Math.max(2, (r[2] / max) * 100) : 0}%"></i></div><b>${r[1]}</b></div>` : "";
  const bars = (d) => d.you ? `<div class="bars">${bar(d.you, d.max, 1)}${bar(d.riv, d.max)}</div>` : "";
  const thumb = (d) => d.img ? `<div class="th${packshot(d.img[0]) ? " fit" : ""}"><img src="${img(d.img[0])}" alt="">${d.x ? `<em>${d.x}</em>` : d.img.length > 1 && !d.tall ? `<em>${d.img.length}</em>` : ""}</div>` : `<div class="th">${d.big ? d.big : ic(d.q ? "quote" : SCREENS.find((x) => x.id === d.c).i)}</div>`;
  const row = (k) => { const d = ITEMS[k]; return `<button type="button" class="row" data-open="${k}" aria-expanded="false">${thumb(d)}<div>${d.fix ? '<span class="now">Fix now</span>' : ""}<h3>${d.t}</h3>${d.big ? `<p class="bigl">${d.img ? `<b>${d.big}</b> ` : ""}${d.bigl}</p>` : bars(d) || `<p class="bigl">${d.cap ? d.cap.join(". ") : ""}</p>`}</div>${ic("go")}</button>`; };

  const half = (s, scr) => {
    const w = s === "w", home = scr.id === "today", full = Object.keys(ITEMS).filter((k) => ITEMS[k].s === s && (home || ITEMS[k].c === scr.id));
    const picks = home ? scr[w ? "w" : "b"] : full, ks = all[s] ? [...picks, ...full.filter((k) => !picks.includes(k))] : picks;
    const more = home ? `<button type="button" class="more" data-all="${s}">${all[s] ? "Show the top 4" : `Show all ${full.length}`}</button>` : "";
    const body = ks.length ? ks.map(row).join("") + more : `<div class="none">${ic("spark")}<h3>${scr.none[0]}</h3><p>${scr.none[1]}</p></div>`;
    return `<section class="half ${s}" aria-label="${w ? "Working" : "Not working"}"><header>${ic(w ? "up" : "down")}<h2>${w ? "Working" : "Not working"}</h2><span>${full.length}</span></header>${body}</section>`;
  };

  const metric = ([stage, label, y, yn, r, rv, rn, good, link, max = 100]) => {
    const st = good === 2 ? "" : good === 3 ? '<span class="st">Mostly negative</span>' : good ? '<span class="st g">Ahead</span>' : '<span class="st">Behind</span>';
    const tag = link ? "button" : "div";
    return `<${tag} class="met"${link ? ` type="button" data-go="${link}"` : ""}><h3>${stage ? `<b>${stage}</b>` : ""}${label}</h3><div class="num"><strong>${y}</strong>${st}</div>${good < 2 ? `<div class="bars">${bar([r === "21 Dec" ? "28 Dec" : "You", y, yn], max, 1)}${bar([r, rv, rn], max)}</div>` : ""}</${tag}>`;
  };

  const action = ([k, imp, eff, when, meas]) => {
    const st = status[k] || "To do";
    return `<div class="act${st === "Done" ? " done" : ""}"><button type="button" class="chk" data-chk="${k}" aria-pressed="${st === "Done"}" aria-label="Mark done: ${ITEMS[k].act}">${ic("check")}</button><div><h3>${ITEMS[k].act}</h3><p>${imp} impact, ${eff.toLowerCase()} effort. ${when}. ${meas}</p></div><select class="sel" id="st-${k}" data-st="${k}" aria-label="Status: ${ITEMS[k].act}">${["To do", "In progress", "Done"].map((o) => `<option${o === st ? " selected" : ""}>${o}</option>`).join("")}</select><button type="button" class="btn" data-open="${k}">See proof</button></div>`;
  };

  const hits = (scr) => {
    const base = HITS.filter((h) => scr.id === "today" || h.c === scr.id);
    if (!base.length) return "";
    const own = whose === "all" ? base : base.filter((h) => !!h.own === (whose === "you"));
    return `<section class="s"><div class="sh"><h2>Unusually big hits</h2><p>At least 3 times that brand’s usual result</p><div class="seg r" role="group" aria-label="Whose hits">${[["all", "All"], ["you", "Yours"], ["riv", "Rivals"]].map(([v, l]) => `<button type="button" data-who="${v}" aria-pressed="${whose === v}">${l}</button>`).join("")}</div></div>
    <div class="hits" tabindex="0" aria-label="Big hits, scroll sideways">${own.map((h) => `<article class="hit${h.own ? " own" : ""}${packshot(h.img) ? " fit" : ""}"><figure><img src="${img(h.img)}" alt="" loading="lazy"><em>${h.x}</em></figure><div><span class="tagc">${h.own ? "Yours: do more" : `${h.who}: copy this`}</span><h3>${h.t}</h3><small>${h.why}</small></div></article>`).join("") || "<p>None in this capture.</p>"}</div></section>`;
  };

  const render = () => {
    const s = cur, home = s.id === "today", done = s.a.filter((a) => status[a[0]] === "Done").length;
    $("#main").innerHTML = `<div class="top"><div><p>${home ? "Yoga Bar against 4 rivals" : s.n}</p><h1>${s.v}</h1></div>
      <div class="vs">Compared with<div>${["logo_muscleblaze", "logo_thewholetruthfoods", "logo_ritebite_maxprotein", "logo_true_elements"].map((l, i) => { const n = ["MuscleBlaze", "Whole Truth", "RiteBite", "True Elements"][i]; return `<img src="img/${l}.png" alt="${n}" title="${n}">`; }).join("")}</div></div></div>
      <div class="split">${half("w", s)}${half("n", s)}</div>
      <section class="s"><div class="sh"><h2>${home ? "Do these 3 first" : "What to do"}</h2><p id="prog">${done} of ${s.a.length} done</p></div><div class="acts">${s.a.map(action).join("")}</div></section>
      <section class="s"><div class="sh"><h2>${home ? "Where you stand, from first look to purchase" : "The numbers"}</h2><p>You against the strongest rival</p></div><div class="metrics" style="--n:${s.m.length}">${s.m.map(metric).join("")}</div></section>
      ${home ? `<section class="s"><div class="sh"><h2>What changed since 21 Dec</h2></div><div class="since">${SINCE.map(([l, a, b, g, c]) => `<button type="button" data-go="${c}" class="${g ? "" : "d"}">${ic(g ? "up" : "down")}<span>${l}</span><b><s>${a}</s> to ${b}</b></button>`).join("")}</div></section>` : ""}
      ${hits(s)}
      <footer>Public data only. Counts are not spend. Shopping apps and websites were captured on 22 Dec 2026, the rest by 28 Dec 2026.</footer>`;
    $("#nav").innerHTML = SCREENS.map((x, i) => `${x.g && x.g !== SCREENS[i - 1].g ? `<p>${x.g}</p>` : ""}<a href="#${x.id}"${x === s ? ' aria-current="page"' : ""}>${ic(x.i)}<span>${x.n}</span>${x.id === "today" ? "" : `<span class="tally" role="img" aria-label="${of(x.id, "w").length} working, ${of(x.id, "n").length} not working">${[...of(x.id, "w").map(() => '<i class="w"></i>'), ...of(x.id, "n").map(() => "<i></i>")].join("")}</span>`}</a>`).join("");
    list = $$(".row").map((r) => r.dataset.open);
    mark();
  };
  const mark = () => $$(".row").forEach((r) => r.setAttribute("aria-expanded", r.dataset.open === open));

  const show = (k) => {
    const d = ITEMS[k], p = $("#panel"); open = k;
    const pool = list.includes(k) ? list : [k], at = pool.indexOf(k);
    p.innerHTML = `<div class="pb ${d.s}"><span>${d.s === "w" ? "Working" : d.fix ? "Not working: fix now" : "Not working"}, ${name(d.c)}</span>${pool.length > 1 ? `<button type="button" class="ic up" data-step="-1" aria-label="Previous finding">${ic("go")}</button><button type="button" class="ic dn" data-step="1" aria-label="Next finding">${ic("go")}</button>` : ""}<button type="button" class="ic" data-close aria-label="Close">${ic("x")}</button></div>
      <div class="pc"><h2>${d.t}</h2>${d.img ? `<div class="shots${d.img.length === 1 ? " one" : ""}" style="--n:${d.img.length}">${d.img.map((f, i) => `<figure><img src="${img(f)}" alt="${d.cap?.[i] || ""}"><figcaption>${d.cap?.[i] || ""}</figcaption></figure>`).join("")}</div>` : ""}
      ${d.big ? `<div><div class="big">${d.big}</div><p class="bigl">${d.bigl}</p></div>` : bars(d)}${d.note ? `<p>${d.note}.</p>` : ""}
      ${d.q ? `<blockquote>“${d.q[0]}”<small>${d.q[1]}</small></blockquote>` : ""}<div><h3>What this means</h3><p>${d.mean}</p></div>
      <div class="do"><h3>Do this next</h3><p>${d.act}</p><div><button type="button" class="btn p" data-copy="${k}">${ic("copy")}Copy the brief</button></div></div><small>Source: ${d.src}</small></div>`;
    p.hidden = false; p.scrollTop = 0; document.body.classList.add("panel-open"); mark();
    return at;
  };
  const close = () => { if (!open) return; const k = open; open = null; $("#panel").hidden = true; document.body.classList.remove("panel-open"); mark(); (back?.isConnected ? back : $(`[data-open="${k}"]`))?.focus(); };
  const step = (n) => { const i = list.indexOf(open); if (i < 0) return; const k = list[(i + n + list.length) % list.length]; show(k); $(`.row[data-open="${k}"]`)?.scrollIntoView({ block: "nearest" }); $(`#panel [data-step="${n}"]`)?.focus(); };
  let tt; const toast = (m) => { const t = $("#toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 2200); };
  const setStatus = (k, v) => { status[k] = v; save(); const f = document.activeElement?.dataset; const q = f?.chk ? `[data-chk="${k}"]` : `[data-st="${k}"]`; const y = scrollY; render(); scrollTo(0, y); $(q)?.focus({ preventScroll: true }); toast(v === "Done" ? "Marked done" : `Moved to ${v.toLowerCase()}`); };

  const pal = $("#pal"); let sel = 0;
  const palDraw = () => { const w = $("#palq").value.toLowerCase().split(/\s+/).filter(Boolean); const r = Object.entries(ITEMS).filter(([, d]) => { const t = JSON.stringify(d).toLowerCase() + name(d.c).toLowerCase(); return w.every((x) => t.includes(x)); }).slice(0, 9); sel = Math.min(sel, Math.max(0, r.length - 1)); $("#palr").innerHTML = r.map(([k, d], i) => `<button type="button" class="${d.s}${i === sel ? " on" : ""}" data-pick="${k}">${ic(d.s === "w" ? "up" : "down")}<span>${d.t}</span><small>${name(d.c)}</small></button>`).join("") || "<p>No findings match. Try a rival, an app or a product.</p>"; };
  const palOpen = () => { $("#palq").value = ""; sel = 0; palDraw(); pal.showModal(); };
  const pick = (k) => { pal.close(); if (location.hash !== "#" + ITEMS[k].c) { location.hash = ITEMS[k].c; route(); } show(k); };
  $("#palq").addEventListener("input", () => { sel = 0; palDraw(); });
  pal.addEventListener("keydown", (e) => { const b = $$("#palr button"); if (/^Arrow(Up|Down)$/.test(e.key) && b.length) { e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length; palDraw(); $("#palr .on").scrollIntoView({ block: "nearest" }); } if (e.key === "Enter" && b[sel]) { e.preventDefault(); pick(b[sel].dataset.pick); } });
  pal.addEventListener("click", (e) => { if (e.target === pal) pal.close(); });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (b.id === "find") palOpen();
    else if (d.open) { if (open === d.open) close(); else { back = b; show(d.open); } }
    else if ("close" in d) close();
    else if (d.step) step(+d.step);
    else if (d.go) location.hash = d.go;
    else if (d.pick) pick(d.pick);
    else if (d.chk) setStatus(d.chk, status[d.chk] === "Done" ? "To do" : "Done");
    else if (d.all) { all[d.all] = !all[d.all]; render(); $(`[data-all="${d.all}"]`)?.focus({ preventScroll: true }); }
    else if (d.who) { const y = scrollY; whose = d.who; render(); scrollTo(0, y); $(`[data-who="${d.who}"]`).focus({ preventScroll: true }); }
    else if (d.copy) { const i = ITEMS[d.copy]; navigator.clipboard.writeText(`${i.act}\n\nWhy: ${i.t}. ${i.mean}\nSource: ${i.src}`).then(() => toast("Brief copied"), () => toast("Copy was blocked by the browser")); }
  });
  document.addEventListener("change", (e) => { if (e.target.dataset.st) setStatus(e.target.dataset.st, e.target.value); });
  document.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.open ? pal.close() : palOpen(); } else if (e.key === "Escape" && !pal.open) close(); });

  const route = () => { const n = SCREENS.find((x) => "#" + x.id === location.hash) || SCREENS[0]; if (n === cur) return; const first = !cur; cur = n; open = null; all = {}; whose = "all"; $("#panel").hidden = true; document.body.classList.remove("panel-open"); render(); if (!first) { scrollTo(0, 0); $("#main").focus({ preventScroll: true }); } $("#nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" }); };
  addEventListener("hashchange", route); route();
}
