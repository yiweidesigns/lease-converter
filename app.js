// Lease Convert v13: the Convert, Markets and About screens, with live maths and motion.
(() => {
  const { UNITS, PERIODS, FX_FALLBACK, MARKETS } = window.LC_DATA;
  const $ = (id) => document.getElementById(id);
  const byId = Object.fromEntries(MARKETS.map((m) => [m.id, m]));
  // Motion: every timing comes from motion/tokens.js through M; animate() is Motion's vanilla API.
  const M = window.LC_MOTION;
  const { animate } = window.Motion;

  // Short names for the sentence; the pickers show the full name.
  const SHORT = { au: "Australia", cn: "China", hk: "Hong Kong", in: "India", id: "Indonesia", jp: "Japan", my: "Malaysia",
    ph: "the Philippines", sg: "Singapore", kr: "Korea", tw: "Taiwan", th: "Thailand", uk: "the UK", us: "the US", vn: "Vietnam" };
  const CHIP = { ...SHORT, ph: "Philippines", uk: "UK", us: "US" };
  const TIP_NAME = { ...SHORT, ph: "The Philippines", uk: "The UK", us: "The US" };

  // One "check before you quote" question per market: advice, never a claim about the quote.
  const NOTES = {
    au: "Is it net face rent, or gross face rent that includes outgoings?",
    cn: "Does the rent include common-area and management fees, or are they charged on top?",
    hk: "Is the area gross or lettable? Are management fees and government rates charged on top?",
    in: "Is the rent on carpet area? Is common area maintenance (CAM) charged on top?",
    id: "Is the service charge included, or quoted on top of the base rent?",
    jp: "Does the rent include the common-area charge (kyōeki-hi), or is it a separate line?",
    my: "Does the rent include the service charge, or is it charged on top?",
    ph: "Are common-area dues included, or charged on top?",
    sg: "Does the rent include the service charge, or is it charged on top?",
    kr: "Is key money (권리금) asked on top of the rent and deposit?",
    tw: "Is the area registered area (權狀坪), which includes a share of common areas?",
    th: "Does the rent include the service charge and common-area fees?",
    uk: "Is the rent quoted on Zone A (the front of the shop) or on the whole floor?",
    us: "Is the rent NNN (taxes, insurance and CAM on top) or gross? Per year or per month?",
    vn: "The rent is in US dollars: does it include the service charge?",
  };

  const SYM = { AUD: "A$", CNY: "CN¥", HKD: "HK$", INR: "₹", IDR: "Rp ", JPY: "¥", MYR: "RM ", PHP: "₱", SGD: "S$", KRW: "₩", TWD: "NT$", THB: "฿", GBP: "£", USD: "US$" };
  const PER = { sqft: "psf", sqm: "per m²", tsubo: "per tsubo", ping: "per ping", pyeong: "per pyeong" };
  const PERIOD_WORD = { day: "a day", month: "a month", year: "a year" };

  // ---------- state ----------
  const S = {
    tab: "convert", from: "sg", to: "jp",
    area: null, unit: "sqft",              // area in S.unit
    rent: null, mode: "unit", period: "month", // rent per S.unit per period, or total per period
    sheet: null, buf: "", notes: false, lang: false, kept: null, flash: [],
    recent: ["hk", "uk"], openMkt: null, mktQuery: "", // Markets opens with every row closed
  };
  let FX = { rates: FX_FALLBACK.rates, date: null, dateLong: null, live: false };
  // The last rates loaded are kept on the phone, so the app works offline with them.
  const FX_KEY = "lc-fx-v13";
  try { const c = JSON.parse(localStorage.getItem(FX_KEY)); if (c && c.rates && c.date) FX = { ...c, live: false }; } catch { /* none saved */ }

  // ---------- preferences (About → Preferences), kept on this phone ----------
  const PREF_KEY = "lc-prefs";
  const prefs = { theme: "auto", home: "sg", tips: true, lastFrom: null }; // home "" = no default: reopen on the last From market
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY)) || {}); } catch { /* private mode: defaults */ }
  if (prefs.home !== "" && !byId[prefs.home]) prefs.home = "sg";
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* not saved */ } };
  const darkMQ = matchMedia("(prefers-color-scheme: dark)");
  function applyTheme() {
    const dark = prefs.theme === "dark" || (prefs.theme === "auto" && darkMQ.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#191919" : "#f1f1ef");
  }
  darkMQ.addEventListener("change", applyTheme);
  applyTheme();
  function applyHome() { // Convert opens with the default location as From, or with the last one used when there is none
    const h = prefs.home || (byId[prefs.lastFrom] ? prefs.lastFrom : null); if (!h || S.from === h) return;
    S.from = h; S.unit = byId[h].unit; S.period = byId[h].period;
    if (S.to === h) S.to = h === "jp" ? "sg" : "jp";
  }
  applyHome();

  // ---------- the last quote, kept on this phone ----------
  // Back within QUOTE.freshMin: everything is still there (they only stepped out to send it).
  // Later: Area and Rent open blank, and the answer card offers the old quote back for QUOTE.keepHours.
  const QUOTE_KEY = "lc-quote", QUOTE = { freshMin: 30, keepHours: 24 };
  const QUOTE_FIELDS = ["from", "to", "area", "unit", "rent", "mode", "period"];
  let lastQuote = null; // what the Restore line offers; set only when the app cleared the fields itself
  const hasFigures = (q) => q && (q.area != null || q.rent != null);
  function snapshot() { const q = { at: Date.now() }; for (const k of QUOTE_FIELDS) q[k] = S[k]; return q; }
  function saveQuote() { // a blank screen never overwrites the last quote
    if (!hasFigures(S)) return;
    try { localStorage.setItem(QUOTE_KEY, JSON.stringify(snapshot())); } catch { /* not saved */ }
  }
  function putQuote(q) { for (const k of QUOTE_FIELDS) S[k] = q[k]; }
  function staleQuote(q, gap) { // past freshMin: blank fields, and a Restore line while it's under keepHours
    S.area = null; S.rent = null; applyHome();
    lastQuote = gap < QUOTE.keepHours * 3600e3 ? q : null;
  }
  (function arrive() {
    let q = null; try { q = JSON.parse(localStorage.getItem(QUOTE_KEY)); } catch { /* none */ }
    if (!hasFigures(q) || !byId[q.from] || !byId[q.to]) return;
    const gap = Date.now() - q.at;
    if (gap < QUOTE.freshMin * 60e3) putQuote(q); else staleQuote(q, gap);
  })();
  // The app usually stays alive in the background, so the same check runs when it comes back.
  let hiddenAt = null;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); saveQuote(); return; }
    const gap = hiddenAt == null ? 0 : Date.now() - hiddenAt; hiddenAt = null;
    if (gap < QUOTE.freshMin * 60e3 || !hasFigures(S) || S.sheet) return;
    staleQuote(snapshot(), gap); S.notes = false; render();
  });
  function restoreQuote() {
    const q = lastQuote; if (!q) return;
    lastQuote = null; putQuote(q); S.flash = ["area", "rent"]; render();
    setTimeout(() => { S.flash = []; renderSentence(); }, 1200);
  }
  function restoreLine() {
    const q = lastQuote; if (!q) return "";
    const cur = byId[q.from].currency, bits = [];
    if (q.area != null) bits.push(areaStr(q.area, q.unit));
    if (q.rent != null) bits.push(q.mode === "unit" ? `${money(cur, q.rent)} ${PER[q.unit]}` : `${money(cur, q.rent, q.rent >= 1e6)} ${PERIOD_WORD[q.period]}`);
    return `<div class="restore"><div class="restore-text"><span class="restore-lab">Last quote · ${CHIP[q.from]} → ${CHIP[q.to]}</span><span class="restore-val num">${bits.join(" at ")}</span></div><button class="restore-btn" id="restoreBtn">Restore</button></div>`;
  }


  // ---------- maths ----------
  const areaSqm = () => (S.area == null ? null : S.area * UNITS[S.unit].sqm);
  const fx = (v, fromCur, toCur) => (v / FX.rates[fromCur]) * FX.rates[toCur];
  function rentSqmMonthFrom() { // rent per m² per month, From currency
    if (S.rent == null) return null;
    const months = PERIODS[S.period].months;
    if (S.mode === "unit") return S.rent / UNITS[S.unit].sqm / months;
    const a = areaSqm(); return a ? S.rent / months / a : null;
  }
  function result() {
    const f = byId[S.from], t = byId[S.to];
    const r = rentSqmMonthFrom();
    const rTo = r == null ? null : fx(r, f.currency, t.currency);
    const a = areaSqm();
    return {
      f, t,
      rentTo: rTo == null ? null : rTo * UNITS[t.unit].sqm * PERIODS[t.period].months,
      areaTo: a == null ? null : a / UNITS[t.unit].sqm,
      totalMonthTo: rTo != null && a ? rTo * a : (S.mode === "total" && S.rent != null ? fx(S.rent / PERIODS[S.period].months, f.currency, t.currency) : null),
    };
  }

  // ---------- formatting ----------
  const group = (n, d) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  // Currencies quoted without a minor unit: no decimals, ever.
  const NO_DECIMALS = new Set(["JPY", "KRW", "IDR", "VND"]);
  const decimalsFor = (cur) => (NO_DECIMALS.has(cur) ? 0 : 2);
  // Round figures carry no ".00"; millions and billions drop trailing zeros (6M, 6.5M, 1.79M).
  const noRoundDecimals = (s) => s.replace(/\.0+$/, "");
  const trimZeros = (s) => s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
  function fmt(n, cur) {
    const a = Math.abs(n);
    if (a >= 1e9) return trimZeros(group(n / 1e9, 2)) + "B";
    if (a >= 100 || decimalsFor(cur) === 0) return group(n, 0);
    return noRoundDecimals(group(n, 2));
  }
  const compact = (n) => {
    const a = Math.abs(n);
    if (a >= 1e9) return trimZeros(group(n / 1e9, 2)) + "B";
    if (a >= 1e6) return trimZeros(group(n / 1e6, 2)) + "M";
    return group(n, 0);
  };
  const money = (cur, n, short) => SYM[cur] + (short ? compact(n) : fmt(n, cur));
  const areaStr = (n, unit) => noRoundDecimals(group(n, n >= 1000 ? 0 : 1)) + " " + UNITS[unit].label;
  const rawNum = (n) => String(+n.toFixed(2));

  // ---------- render: Convert ----------
  // The quote sentence as parts, so the screen and the copied text come from the same state.
  function sentenceParts() {
    const f = byId[S.from];
    const areaText = S.area == null ? null : areaStr(S.area, S.unit);
    let rentText = null, tail;
    if (S.rent == null) tail = PERIOD_WORD[S.period] + ".";
    else if (S.mode === "unit") { rentText = `${money(f.currency, S.rent)} ${PER[S.unit]}`; tail = PERIOD_WORD[S.period] + "."; }
    else { rentText = `${money(f.currency, S.rent, S.rent >= 1e6)} ${PERIOD_WORD[S.period]}`; tail = "in total."; }
    return { areaText, rentText, tail };
  }

  function renderSentence() {
    const P = sentenceParts();
    const tok = (key, text, empty, num) => `<button class="tok${num ? " num" : ""}${empty ? " empty" : ""}${S.sheet === key ? " is-editing" : ""}${S.flash.includes(key) ? " flash" : ""}" data-edit="${key}"${empty ? ` aria-label="${key}, empty"` : ""}>${text}</button>`;
    const areaTok = P.areaText == null ? tok("area", "area", true) : tok("area", P.areaText, false, true);
    const rentTok = P.rentText == null ? tok("rent", "rent", true) : tok("rent", P.rentText, false, true);
    // Keep keyboard focus on the token that had it across the re-render.
    const focused = document.activeElement && document.activeElement.closest && document.activeElement.closest("#sentence [data-edit]");
    const focusKey = focused ? focused.dataset.edit : null;
    $("sentence").innerHTML = `<span>A</span> ${areaTok} <span>shop in</span> ${tok("from", SHORT[S.from])} <span>at</span> ${rentTok} <span>${P.tail}</span>`;
    if (focusKey) $("sentence").querySelector(`[data-edit="${focusKey}"]`)?.focus();
    const hint = $("hint");
    if (S.kept) { hint.className = "kept"; hint.innerHTML = `<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><use href="#i-check"/></svg>${S.kept}`; }
    else { hint.className = "hint"; hint.textContent = S.area == null && S.rent == null ? "Tap area or rent to start. Either one works." : "Tap any field to change it"; }
  }

  // The copied message: the quote on one line, the converted figures on the next.
  function copyText() {
    const P = sentenceParts(), R = result();
    let first;
    if (P.areaText && P.rentText) first = `A ${P.areaText} shop in ${SHORT[S.from]} at ${P.rentText} ${P.tail}`;
    else if (P.areaText) first = `A ${P.areaText} shop in ${SHORT[S.from]}.`;
    else first = `A shop in ${SHORT[S.from]} at ${P.rentText} ${P.tail}`;
    const parts = [];
    if (R.rentTo != null) parts.push(`${money(R.t.currency, R.rentTo)} ${PER[R.t.unit].replace("psf", "per sq ft")} ${PERIOD_WORD[R.t.period]}`);
    if (R.areaTo != null) parts.push(areaStr(R.areaTo, R.t.unit));
    if (R.totalMonthTo != null) parts.push(`${money(R.t.currency, R.totalMonthTo, true)} a month in total`);
    return `${first}\nIn ${SHORT[S.to]}: ${parts.join(", ")}.`;
  }

  function notesFor() {
    const ids = [...new Set([S.from, S.to])];
    return ids.map((id) => ({ id, text: NOTES[id] })).filter((n) => n.text);
  }

  function renderAnswer() {
    const R = result();
    const hasAny = R.rentTo != null || R.areaTo != null || R.totalMonthTo != null;
    const chip = `<button class="chip" data-edit="to">${CHIP[S.to]}<svg class="ico xs" viewBox="0 0 256 256"><use href="#i-caret"/></svg></button>`;
    if (!hasAny) {
      answerFx.shown = false; answerFx.pending = false;
      notesLabel.key = null; // the label shows again when an answer next appears
      $("answerWrap").innerHTML = `<div class="answer-empty"><div class="answer-head"><span>In</span>${chip}<span>that’s…</span></div><p>The answer appears here as soon as you fill in the area or the rent.</p>${restoreLine()}</div>`;
      $("rateLine").textContent = "";
      return;
    }
    const notes = notesFor();
    const t = R.t;
    let main;
    if (R.rentTo != null) main = `<span class="big-num num">${money(t.currency, R.rentTo)}</span><span class="big-unit dim">${PER[t.unit].replace("psf", "per sq ft")} ${PERIOD_WORD[t.period]}</span>`;
    else if (R.totalMonthTo != null) main = `<span class="big-num num">${money(t.currency, R.totalMonthTo, true)}</span><span class="big-unit dim">a month for the whole space</span>`;
    else main = `<span class="big-num num">${areaStr(R.areaTo, t.unit)}</span><span class="big-unit dim">of floor area</span>`;
    const extras = [];
    if (R.areaTo != null && R.rentTo != null) extras.push(`<div class="extra"><span class="extra-val num">${areaStr(R.areaTo, t.unit)}</span><span class="extra-lab dim">Area</span></div>`);
    if (R.totalMonthTo != null && R.rentTo != null) extras.push(`<div class="extra"><span class="extra-val num">${money(t.currency, R.totalMonthTo, true)}</span><span class="extra-lab dim">Total a month</span></div>`);
    // Notes open under the card, so the answer stays readable while you check them.
    const tip = S.notes ? `<div class="tip-clip" id="tipClip"><div class="tip" id="tip" role="region" aria-label="Before you quote, check">
        <div class="tip-title">Before you quote, check</div>
        ${notes.map((n) => `<div class="tip-note"><span class="tip-mkt">${TIP_NAME[n.id]}</span><span class="tip-text">${n.text}</span></div>`).join("")}
        <button class="tip-ok" id="tipOk">Got it</button></div></div>` : "";
    const hadFocus = document.activeElement && document.activeElement.id === "notesBtn";
    if (!answerFx.shown) { answerFx.shown = true; answerFx.pending = true; }
    // "2 to check" shows for a few seconds when an answer (or a new pair of markets) appears,
    // then the pill shrinks back to the ⓘ. Re-renders while typing don't restart it.
    const key = notes.map((n) => n.id).join();
    const fresh = notes.length > 0 && key !== notesLabel.key;
    if (fresh) { notesLabel.key = key; notesLabel.until = Date.now() + NOTES_LABEL_MS; }
    const labelled = !fresh && Date.now() < notesLabel.until;
    $("answerWrap").innerHTML = `<div class="answer">
      <div class="answer-head"><span class="dim">In</span>${chip}<span class="dim">that’s</span>
        ${notes.length && prefs.tips ? `<button class="notes-btn${S.notes ? " is-on" : ""}${labelled ? " is-labelled" : ""}" id="notesBtn" aria-expanded="${S.notes}" aria-controls="tip" aria-label="${notes.length} ${notes.length === 1 ? "note" : "notes"} to check before you quote"><svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><use href="#i-info"/></svg><span class="notes-count num" aria-hidden="true">${notes.length}</span><span class="notes-label" aria-hidden="true">to check</span></button>` : ""}
      </div>
      <div class="answer-main">${main}</div>
      ${extras.length ? `<div class="divider"></div><div class="extras">${extras.join("")}</div>` : ""}
    </div>${tip}`;
    if (hadFocus) $("notesBtn")?.focus();
    // The first answer waits out of sight behind an open sheet, then rises as the sheet leaves.
    if (answerFx.pending) {
      if (S.sheet) $("answerWrap").querySelector(".answer").style.opacity = 0;
      else { answerFx.pending = false; playAnswerIn(); }
    }
    if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => $("notesBtn")?.classList.add("is-labelled")));
    clearTimeout(notesLabel.timer);
    if (notes.length && Date.now() < notesLabel.until) {
      notesLabel.timer = setTimeout(() => $("notesBtn")?.classList.remove("is-labelled"), notesLabel.until - Date.now());
    }
    announce(R);
    const f = R.f;
    if (f.currency !== t.currency) {
      const one = fx(1, f.currency, t.currency);
      $("rateLine").innerHTML = `<span class="num">1 ${SYM[f.currency].trim()} = ${SYM[t.currency]}${one >= 100 ? group(one, 0) : group(one, one >= 1 ? 2 : 4)}</span> · ${FX.date ? "rates " + FX.date : "approximate rates"}`;
    } else $("rateLine").textContent = "";
  }

  // ---------- motion moment 1: the answer appears ----------
  const answerFx = { shown: false, pending: false };
  function playAnswerIn() {
    const card = $("answerWrap").querySelector(".answer");
    if (!card) return;
    const A = M.MOMENTS.answer;
    if (M.reduced()) { animate(card, { opacity: [0, 1] }, M.tween(A.fade)); return; }
    const rise = M.spring(A.rise), fade = M.tween(A.fade, "enter");
    animate(card, { opacity: [0, 1], y: [A.y, 0], filter: M.blurFrom() }, { ...rise, opacity: fade, filter: fade });
    const later = card.querySelectorAll(".divider, .extras");
    const delay = M.sec(A.stagger);
    if (later.length) animate(later, { opacity: [0, 1], y: [A.y / 2, 0] }, { ...rise, delay, opacity: { ...fade, delay } });
  }

  const NOTES_LABEL_MS = 2800;
  const notesLabel = { key: null, until: 0, timer: null };

  // Screen readers hear the new answer once typing pauses, not on every key.
  let announceTimer;
  function announce(R) {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const t = R.t; let msg = "";
      if (R.rentTo != null) msg = `In ${SHORT[S.to]}: ${money(t.currency, R.rentTo)} ${PER[t.unit].replace("psf", "per square foot")} ${PERIOD_WORD[t.period]}.`;
      else if (R.totalMonthTo != null) msg = `In ${SHORT[S.to]}: ${money(t.currency, R.totalMonthTo, true)} a month for the whole space.`;
      else if (R.areaTo != null) msg = `In ${SHORT[S.to]}: ${areaStr(R.areaTo, t.unit)}.`;
      $("answerLive").textContent = msg;
    }, 700);
  }

  function renderConvert() {
    if (!prefs.home && prefs.lastFrom !== S.from) { prefs.lastFrom = S.from; savePrefs(); } // remembered only while there is no default
    if (hasFigures(S)) { lastQuote = null; saveQuote(); } // typing a new quote retires the old one
    renderSentence(); renderAnswer();
    const R = result();
    // Copy turns on with the answer's entrance, not while the answer is still waiting behind a sheet.
    $("copyBtn").disabled = !(R.rentTo != null || R.areaTo != null || R.totalMonthTo != null) || answerFx.pending;
  }

  // ---------- render: Markets page ----------
  const conv = (m) => `${PER[m.unit].replace("psf", "per sq ft")} ${PERIOD_WORD[m.period]} · ${m.currency}`;
  function renderMarkets() {
    const q = S.mktQuery.trim().toLowerCase();
    const list = MARKETS.filter((m) => !q || m.name.toLowerCase().includes(q) || m.currency.toLowerCase().includes(q));
    $("mktList").innerHTML = list.length ? list.map((m) => {
      const open = S.openMkt === m.id;
      return `<div class="mkt-row${open ? " is-open" : ""}">
        <button class="mkt-row-head" data-mkt="${m.id}" aria-expanded="${open}"><span><div class="mkt-name">${m.name}</div><div class="mkt-meta">${conv(m)}</div></span>
          <span class="ico-wrap mkt-caret"><svg class="ico sm" viewBox="0 0 256 256"><use href="#i-caret"/></svg></span></button>
        ${open ? mktDetailHTML(m) : ""}
      </div>`;
    }).join("") : `<div class="no-match">No market matches “${S.mktQuery}”.</div>`;
    const open = S.openMkt && mktRow(S.openMkt); // set through Motion so it can turn back smoothly
    if (open) animate(open.querySelector(".mkt-caret"), { rotate: 180 }, { duration: 0 });
  }

  const mktDetailHTML = (m) => `<div class="mkt-clip"><div class="mkt-detail"><div><div class="d-label">Area</div><p class="d-text">${m.basis}</p></div>
          <div class="check-box"><div class="d-label">Check before you quote</div><p class="d-text">${NOTES[m.id]}</p></div></div></div>`;

  // ---------- motion moment 9: market rows open and close ----------
  // The same slide as the notes panel: the details slide out from under the row while the row
  // grows, and slide back under it on close. Rows change in place, so one can close while
  // another opens.
  function toggleMkt(id) {
    const prev = S.openMkt;
    S.openMkt = prev === id ? null : id;
    if (prev) collapseMkt(prev);
    if (S.openMkt) expandMkt(S.openMkt);
  }
  const mktRow = (id) => $("mktList").querySelector(`[data-mkt="${id}"]`)?.closest(".mkt-row");
  const slideIn = (clip, inner, h, p) => { const q = Math.max(0, Math.min(1, p)); clip.style.height = h * q + "px"; inner.style.transform = `translateY(${-h * (1 - q)}px)`; };
  function setRowOpen(row, open) {
    const K = M.MOMENTS.markets;
    row.classList.toggle("is-open", open);
    row.querySelector(".mkt-row-head").setAttribute("aria-expanded", open);
    animate(row.querySelector(".mkt-caret"), { rotate: open ? 180 : 0 }, M.reduced() ? { duration: 0 } : M.spring(K.caret));
  }
  function expandMkt(id) {
    const row = mktRow(id); if (!row) return;
    const K = M.MOMENTS.markets;
    row.querySelector(".mkt-clip")?.remove(); // a close still running on this row
    row.insertAdjacentHTML("beforeend", mktDetailHTML(byId[id]));
    setRowOpen(row, true);
    const clip = row.querySelector(".mkt-clip"), inner = clip.firstElementChild, v = views();
    const h = clip.getBoundingClientRect().height, start = v.scrollTop;
    const bottom = clip.getBoundingClientRect().top - v.getBoundingClientRect().top + start + h + 16;
    const target = Math.max(start, Math.min(bottom - v.clientHeight, v.scrollHeight - v.clientHeight));
    if (M.reduced()) { v.scrollTop = target; animate(inner, { opacity: [0, 1] }, M.tween(K.fade)); return; }
    slideIn(clip, inner, h, 0);
    animate(inner, { opacity: [0, 1], filter: M.blurFrom() }, M.tween(K.fade, "enter"));
    animate(0, 1, { ...M.spring(K.open), onUpdate: (p) => { slideIn(clip, inner, h, p); v.scrollTop = start + (target - start) * Math.min(1, p); } })
      .finished.then(() => { if (clip.isConnected) { clip.style.height = ""; inner.style.transform = ""; } });
  }
  function collapseMkt(id) {
    const row = mktRow(id); if (!row) return;
    const clip = row.querySelector(".mkt-clip"), K = M.MOMENTS.markets;
    setRowOpen(row, false);
    if (!clip) return;
    if (M.reduced()) { clip.remove(); return; }
    const inner = clip.firstElementChild, h = clip.getBoundingClientRect().height;
    clip.classList.add("is-leaving");
    animate(inner, { opacity: 0, filter: `blur(${M.TOKENS.blur}px)` }, M.tween(K.fade, "standard"));
    animate(1, 0, { ...M.tween(K.close, K.closeEase), onUpdate: (p) => slideIn(clip, inner, h, p) })
      .finished.then(() => clip.remove());
  }

  // ---------- sheets ----------
  let opener = null; // the token or chip that opened the sheet, to return focus to
  function openSheet(kind) {
    opener = kind;
    S.notes = false; S.lang = false; S.sheet = kind; S.kept = null; S.flash = [];
    if (kind === "area") S.buf = S.area == null ? "" : rawNum(S.area);
    if (kind === "rent") S.buf = S.rent == null ? "" : rawNum(S.rent);
    render();
    const sh = $("sheet");
    sh.setAttribute("aria-label", { area: "Area", rent: "Rent", from: "Convert from", to: "Convert to" }[kind]);
    sh.focus({ preventScroll: true });
  }
  function closeSheet() {
    S.sheet = null; render();
    if (opener) document.querySelector(`[data-edit="${opener}"]`)?.focus({ preventScroll: true });
    opener = null;
  }

  function renderSheet() {
    const layer = $("sheetLayer"), sh = $("sheet");
    if (!S.sheet) { if (!layer.hidden && !sheetFx.closing) playSheetOut(); return; }
    // A sheet reopened while the last one is still leaving starts over as a fresh sheet.
    const fresh = layer.hidden || sheetFx.closing;
    if (sheetFx.closing) { sheetFx.closing = false; layer.style.pointerEvents = ""; }
    layer.hidden = false;
    if (S.sheet === "area" || S.sheet === "rent") {
      if (fresh || !sh.querySelector(".keypad")) { sh.innerHTML = editSheetHTML(); typingFx.fresh = true; }
      updateEditSheet();
    } else {
      if (fresh || !sh.querySelector(".mkt-sheet")) { sh.innerHTML = marketSheetHTML(); renderPickList(); scrollToCurrent(); }
    }
    if (fresh) playSheetIn();
  }

  // ---------- motion moment 2: sheets open and close ----------
  const sheetFx = { closing: false, anims: [] };
  function stopSheetFx() { sheetFx.anims.forEach((a) => a.stop()); sheetFx.anims = []; }
  function playSheetIn() {
    const Sm = M.MOMENTS.sheet, sh = $("sheet"), scrim = $("scrim");
    stopSheetFx();
    if (M.reduced()) {
      const t = M.tween(Sm.scrim);
      sheetFx.anims = [animate(sh, { opacity: [0, 1], y: ["0%", "0%"] }, t), animate(scrim, { opacity: [0, 1] }, t)]; // fade only, no slide
      return;
    }
    sheetFx.anims = [
      animate(sh, { y: ["100%", "0%"], opacity: 1 }, M.spring(Sm.open)),
      animate(scrim, { opacity: [0, 1] }, M.tween(Sm.scrim, "enter")),
    ];
  }
  function playSheetOut() {
    const Sm = M.MOMENTS.sheet, layer = $("sheetLayer"), sh = $("sheet"), scrim = $("scrim");
    stopSheetFx();
    sheetFx.closing = true;
    layer.style.pointerEvents = "none"; // taps go straight through to the screen while it leaves
    const t = M.tween(Sm.close, Sm.closeEase);
    sheetFx.anims = [animate(sh, M.reduced() ? { opacity: 0 } : { y: "100%" }, t), animate(scrim, { opacity: 0 }, t)];
    Promise.all(sheetFx.anims.map((a) => a.finished)).then(() => {
      if (!sheetFx.closing) return; // reopened meanwhile
      sheetFx.closing = false; sheetFx.anims = [];
      layer.style.pointerEvents = ""; layer.hidden = true; sh.innerHTML = "";
    });
  }

  function editSheetHTML() {
    const keys = ["1","2","3","4","5","6","7","8","9",".","0","back"];
    return `<div class="grabber"></div>
      <div class="sheet-head"><span class="sheet-label">${S.sheet === "area" ? "Area" : "Rent"}</span><div class="sheet-actions"><button class="clear-btn" id="clearBtn">Clear</button><button class="done-btn" id="doneBtn">Done</button></div></div>
      <div class="big-value" id="bigValue"></div>
      <div class="live" id="livePreview"></div>
      <div class="segs" id="segs"></div>
      <div class="keypad">${keys.map((k) => `<button class="key" data-key="${k}" aria-label="${k === "back" ? "Delete" : k === "." ? "Decimal point" : k}"><span class="key-hl" aria-hidden="true"></span>${k === "back" ? '<svg class="ico" viewBox="0 0 256 256" aria-hidden="true"><use href="#i-back"/></svg>' : k}</button>`).join("")}</div>`;
  }

  // Whole-number currencies have no decimal point to type.
  const noDecimalKey = () => S.sheet === "rent" && decimalsFor(byId[S.from].currency) === 0;

  function updateEditSheet() {
    const f = byId[S.from];
    const radio = (attr, val, on, label) => `<button role="radio" aria-checked="${on}" data-${attr}="${val}" class="${on ? "is-on" : ""}">${label}</button>`;
    if (S.sheet === "area") {
      renderValue("", UNITS[S.unit].label);
      const units = ["sqm", "sqft"]; if (!units.includes(f.unit)) units.push(f.unit);
      if (!units.includes(S.unit)) units.push(S.unit);
      $("segs").innerHTML = `<div class="seg" role="radiogroup" aria-label="Unit">${units.map((u) => radio("unit", u, S.unit === u, UNITS[u].label)).join("")}</div>`;
    } else {
      renderValue(SYM[f.currency], null);
      $("segs").innerHTML = `<div class="seg" role="radiogroup" aria-label="Rent for">${radio("mode", "unit", S.mode === "unit", "Per " + UNITS[S.unit].label)}${radio("mode", "total", S.mode === "total", "Whole space")}</div>
        <div class="seg" role="radiogroup" aria-label="Period">${["day","month","year"].map((p) => radio("period", p, S.period === p, p[0].toUpperCase() + p.slice(1))).join("")}</div>`;
    }
    syncClear();
    const dot = $("sheet").querySelector('[data-key="."]');
    if (dot) dot.disabled = noDecimalKey();
    const R = result(), t = R.t;
    let live = "";
    if (S.sheet === "area" && R.areaTo != null) live = `= ${areaStr(R.areaTo, t.unit)} in ${SHORT[S.to]}`;
    if (S.sheet === "rent") {
      if (R.rentTo != null) live = `= ${money(t.currency, R.rentTo)} ${PER[t.unit].replace("psf", "per sq ft")} ${PERIOD_WORD[t.period]} in ${SHORT[S.to]}`;
      else if (R.totalMonthTo != null) live = `= ${money(t.currency, R.totalMonthTo, true)} a month in ${SHORT[S.to]}. Add the area for a rate.`;
    }
    $("livePreview").textContent = live;
  }

  function marketSheetHTML() {
    return `<div class="grabber"></div>
      <div class="sheet-head" style="padding-bottom:12px"><span class="sheet-title">${S.sheet === "from" ? "Convert from" : "Convert to"}</span><button class="close-btn" id="closeBtn" aria-label="Close"><svg class="ico sm" viewBox="0 0 256 256"><use href="#i-close"/></svg></button></div>
      <div class="mkt-sheet"><div class="mkt-scroll" id="pickList"></div></div>`;
  }

  function renderPickList() {
    const cur = S.sheet === "from" ? S.from : S.to;
    const row = (m, inAll) => `<button class="mkt-opt${inAll && m.id === cur ? " is-cur" : ""}" data-pick="${m.id}"><span><div class="mkt-name">${m.name}</div><div class="mkt-meta">${conv(m)}</div></span>${m.id === cur ? '<svg class="ico sm" viewBox="0 0 256 256"><use href="#i-check"/></svg>' : ""}</button>`;
    const recent = S.recent.filter((id) => byId[id]).slice(0, 2);
    $("pickList").innerHTML = `<div class="group-label">Recent</div>${recent.map((id) => row(byId[id])).join("")}<div class="group-label">All markets</div>`
      + MARKETS.map((m) => row(m, true)).join("");
  }
  // The list opens with the current market in the middle, when it is further down than the first screen.
  function scrollToCurrent() {
    const list = $("pickList"), cur = list.querySelector(".is-cur");
    if (cur && cur.offsetTop + cur.offsetHeight > list.clientHeight) list.scrollTop = cur.offsetTop - (list.clientHeight - cur.offsetHeight) / 2;
    const edge = () => list.classList.toggle("has-more", list.scrollTop + list.clientHeight < list.scrollHeight - 2);
    edge(); list.addEventListener("scroll", edge, { passive: true });
  }

  function pick(id) {
    let kept = null, flash = [];
    if (S.sheet === "from") {
      if (id !== S.from) {
        // Changing From corrects the input: keep the typed numbers and read them
        // in the new market's currency, unit and period. Never convert them.
        const m = byId[id];
        S.from = id; S.unit = m.unit; S.period = m.period;
        if (S.rent != null && decimalsFor(m.currency) === 0) S.rent = Math.round(S.rent);
        if (S.area != null || S.rent != null) {
          kept = `Changed to ${SHORT[id]}. Your figures are kept.`;
          flash = ["from", ...(S.area != null ? ["area"] : []), ...(S.rent != null ? ["rent"] : [])];
        }
      }
    } else S.to = id;
    S.recent = [id, ...S.recent.filter((r) => r !== id)].slice(0, 4);
    closeSheet();
    if (kept) {
      S.kept = kept; S.flash = flash; renderSentence();
      setTimeout(() => { S.flash = []; renderSentence(); }, 1200);
    }
  }

  // Rent in the new From market's currency, unit and period (same mode).
  function convertRentTo(oldFrom, newFrom) {
    const o = byId[oldFrom], n = byId[newFrom];
    const months = PERIODS[S.period].months;
    if (S.mode === "unit") {
      const perSqmMonth = S.rent / UNITS[S.unit].sqm / months;
      return fx(perSqmMonth, o.currency, n.currency) * UNITS[n.unit].sqm * PERIODS[n.period].months;
    }
    return fx(S.rent / months, o.currency, n.currency) * PERIODS[n.period].months;
  }

  function key(k) {
    let b = S.buf;
    if (k === "back") b = b.slice(0, -1);
    else if (k === ".") { if (noDecimalKey()) return shakeValue(); if (!b.includes(".")) b = (b || "0") + "."; }
    else {
      // Full: the figure shakes instead of silently ignoring the key.
      if (b.replace(".", "").length >= 10) return shakeValue();
      if (b.includes(".") && b.split(".")[1].length >= 2) return shakeValue();
      b = b === "0" ? k : b + k;
    }
    S.buf = b;
    const v = b === "" || b === "." ? null : parseFloat(b);
    if (S.sheet === "area") S.area = v; else S.rent = v;
    renderConvert(); updateEditSheet();
  }

  // ---------- motion moment 8: typing a number ----------
  // The figure is drawn one character per span, each with a stable key: integer digits by
  // position from the left, the thousands comma by how many digits sit to its right, so the
  // comma in 1,200 is the same comma in 12,000 and glides one digit over instead of blinking.
  function valueChars(prefix) {
    const [int, frac] = S.buf === "" ? ["0", undefined] : S.buf.split(".");
    const digits = int === "" ? "0" : int;
    const out = [...prefix].map((c, i) => ({ k: "p" + i, c }));
    [...digits].forEach((c, i) => {
      out.push({ k: "d" + i, c });
      const right = digits.length - 1 - i;
      if (right > 0 && right % 3 === 0) out.push({ k: "c" + right, c: "," });
    });
    if (frac !== undefined) { out.push({ k: "dot", c: "." }); [...frac].forEach((c, i) => out.push({ k: "f" + i, c })); }
    return out;
  }
  const typingFx = { fresh: true }; // fresh: the sheet just opened, so draw without motion
  const FONT = { "": 48, m: 38, s: 30 }; // keep in step with .big-value[data-size] in proto.css
  function renderValue(prefix, unitLabel) {
    const box = $("bigValue"), T = M.MOMENTS.typing;
    const chars = valueChars(prefix);
    const len = chars.length;
    const size = len > 15 ? "s" : len > 10 ? "m" : ""; // long figures step down instead of wrapping
    // Where every character is now, before redrawing.
    const old = {};
    if (!typingFx.fresh) box.querySelectorAll("[data-k]").forEach((el) => { const r = el.getBoundingClientRect(); old[el.dataset.k] = { x: r.left, y: r.top, t: el.textContent, el }; });
    const oldSize = box.dataset.size;
    box.innerHTML = `<span class="v num">${chars.map((c) => `<span class="ch" data-k="${c.k}">${c.c}</span>`).join("")}<span class="caret" data-k="caret"></span></span>${unitLabel ? `<span class="u" data-k="u">${unitLabel}</span>` : ""}`;
    box.dataset.size = size;
    if (typingFx.fresh) { typingFx.fresh = false; return; }
    const v = box.querySelector(".v");
    const fade = M.tween(T.gone, "enter");
    if (M.reduced()) { box.querySelectorAll(".ch, .u").forEach((el) => { const o = old[el.dataset.k]; if (!o || o.t !== el.textContent) animate(el, { opacity: [0, 1] }, fade); }); return; }
    if (oldSize !== size) { animate(v, { scale: [FONT[oldSize] / FONT[size], 1] }, M.spring(T.shift)); return; } // the whole figure eases to its new size
    const seen = new Set();
    box.querySelectorAll("[data-k]").forEach((el) => {
      const k = el.dataset.k, o = old[k], r = el.getBoundingClientRect();
      seen.add(k);
      if (o && o.t === el.textContent) { // same character: glide from where it was
        const dx = o.x - r.left;
        if (Math.abs(dx) > 0.5) animate(el, { x: [dx, 0] }, M.spring(T.shift));
      } else if (k !== "caret") {         // new character: rises into place, coming into focus
        animate(el, { opacity: [0, 1], y: [T.y, 0], scale: [T.scaleFrom, 1], filter: M.blurFrom() }, { ...M.spring(T.digit), opacity: fade, filter: fade });
      }
    });
    // Deleted characters: a copy drops away from where the old one stood.
    const vr = v.getBoundingClientRect();
    for (const [k, o] of Object.entries(old)) {
      if (seen.has(k) || k === "caret" || k === "u") continue;
      const ghost = o.el.cloneNode(true);
      ghost.classList.add("ghost"); ghost.removeAttribute("data-k");
      ghost.style.left = o.x - vr.left + "px";
      v.append(ghost);
      animate(ghost, { opacity: [1, 0], scale: [1, T.scaleFrom], filter: ["blur(0px)", `blur(${M.TOKENS.blur}px)`] }, M.tween(T.gone, "exit")).finished.then(() => ghost.remove());
    }
  }
  function shakeValue() {
    if (M.reduced()) return;
    const T = M.MOMENTS.typing, d = T.shake, v = $("bigValue")?.querySelector(".v");
    if (v) animate(v, { x: [0, -d, d, -d * 0.6, d * 0.6, -d * 0.25, 0] }, M.tween(T.shakeTime));
  }
  // Clear shows only when there is something to clear; it fades and settles in, and leaves the same way.
  function syncClear() {
    const btn = $("clearBtn"); if (!btn) return;
    const show = S.buf !== "", T = M.MOMENTS.typing;
    if (btn.dataset.on === String(show)) return;
    const first = btn.dataset.on === undefined;
    btn.dataset.on = show;
    if (first || M.reduced()) { btn.style.visibility = show ? "" : "hidden"; btn.style.opacity = show ? 1 : 0; return; }
    btn.style.visibility = "";
    const a = animate(btn, show ? { opacity: [0, 1], scale: [0.9, 1] } : { opacity: 0, scale: 0.9 }, M.tween(T.clear, show ? "enter" : "exit"));
    if (!show) a.finished.then(() => { if (btn.dataset.on === "false") btn.style.visibility = "hidden"; });
  }
  // Keypad keys shrink a little under a finger and spring back.
  let pressedKey = null;
  document.addEventListener("pointerdown", (e) => {
    const k = e.target.closest(".key"); if (!k || k.disabled || M.reduced()) return;
    const T = M.MOMENTS.typing;
    pressedKey = k;
    animate(k, { scale: T.keyScale }, M.spring(T.keyPress));
    animate(k.querySelector(".key-hl"), { opacity: 1, scale: [0.7, 1] }, M.spring(T.keyPress)); // the round highlight blooms
  });
  for (const ev of ["pointerup", "pointercancel"]) document.addEventListener(ev, () => {
    if (!pressedKey) return;
    const T = M.MOMENTS.typing;
    animate(pressedKey, { scale: 1 }, M.spring(T.keyPress));
    animate(pressedKey.querySelector(".key-hl"), { opacity: 0 }, M.tween(T.keyGlow)); // and fades after release
    pressedKey = null;
  });

  // ---------- render all ----------
  function render() {
    for (const v of ["convert", "markets", "about"]) $("view-" + v).hidden = S.tab !== v;
    document.querySelectorAll(".nav-tab").forEach((b) => { b.classList.toggle("is-on", b.dataset.tab === S.tab); b.setAttribute("aria-current", b.dataset.tab === S.tab ? "page" : "false"); });
    $("greeting").textContent = { convert: "convert a quote.", markets: "markets.", about: "about." }[S.tab];
    $("logoBtn").classList.toggle("is-on", S.tab === "about");
    $("globeBtn").classList.toggle("is-on", S.lang);
    $("globeBtn").setAttribute("aria-expanded", S.lang);
    syncLang();
    $("actions").hidden = S.tab !== "convert";
    if (S.tab === "convert") renderConvert();
    if (S.tab === "markets") renderMarkets();
    if (S.tab === "about") renderAbout();
    renderSheet();
    // Motion that follows from what changed since the last render.
    const tabChanged = chromeFx.tab !== null && chromeFx.tab !== S.tab;
    placeBubble(tabChanged);
    if (tabChanged) { playTab(chromeFx.tab, S.tab); tiltRuler(S.tab === "about"); if (S.tab === "about") playWave(); }
    if (S.lang && !chromeFx.lang) spinGlobe();
    chromeFx.tab = S.tab; chromeFx.lang = S.lang;
  }

  // ---------- motion moments 5 and 7: tabs, the ruler, the globe, the wave ----------
  const chromeFx = { tab: null, lang: false };
  const TAB_ORDER = { about: -1, convert: 0, markets: 1 }; // About sits at the logo, left of the tabs
  const views = () => $("phone").querySelector(".views");
  function placeBubble(animated) {
    const bubble = $("navBubble"), on = document.querySelector(".nav-tab.is-on");
    const T = M.MOMENTS.tabs;
    if (!on) { animate(bubble, { opacity: 0 }, M.tween(T.fade)); return; } // About: no tab is selected
    const to = { x: on.offsetLeft, width: on.offsetWidth };
    const wasHidden = getComputedStyle(bubble).opacity === "0";
    if (!animated || M.reduced() || wasHidden) animate(bubble, to, { duration: 0 }); // nothing to slide from
    else animate(bubble, to, M.spring(T.bubble));
    animate(bubble, { opacity: 1 }, animated && wasHidden ? M.tween(T.fade, "enter") : { duration: 0 });
  }
  document.fonts?.ready.then(() => placeBubble(false)); // tab widths change once DM Sans arrives
  function playTab(from, to) {
    const T = M.MOMENTS.tabs, view = $("view-" + to);
    const dir = TAB_ORDER[to] > TAB_ORDER[from] ? 1 : -1;
    if (M.reduced()) { animate(view, { opacity: [0, 1] }, M.tween(T.fade)); return; }
    const fade = M.tween(T.fade, "enter");
    animate(view, { opacity: [0, 1], x: [dir * T.x, 0], filter: M.blurFrom() }, { ...M.spring(T.slide), opacity: fade, filter: fade });
  }
  function tiltRuler(on) {
    const H = M.MOMENTS.header;
    animate($("logoIco"), { rotate: on ? H.tiltAngle : 0 }, M.reduced() ? { duration: 0 } : M.spring(H.tilt));
  }
  // ---------- motion moment 10: the language menu, genie style ----------
  // The menu stretches out of the globe button: height first, width a beat behind on a
  // springier curve, so it reads as being pulled out rather than scaled up. Closing draws it
  // back in the other way round: narrow first, then short, into the button.
  const langFx = { closing: false, anims: [] };
  function syncLang() {
    const menu = $("langMenu");
    if (S.lang) {
      if (!menu.hidden && !langFx.closing) return;
      const reopen = langFx.closing; langFx.closing = false;
      langFx.anims.forEach((a) => a.stop());
      menu.hidden = false;
      playLangIn(menu, reopen);
    } else if (!menu.hidden && !langFx.closing) playLangOut(menu);
  }
  const langRows = (menu) => menu.querySelectorAll(".lang-head, .lang-item");
  function playLangIn(menu) {
    const L = M.MOMENTS.lang, rows = langRows(menu);
    if (M.reduced()) {
      menu.style.transform = ""; rows.forEach((r) => { r.style.opacity = ""; r.style.filter = ""; });
      langFx.anims = [animate(menu, { opacity: [0, 1] }, M.tween(L.items))];
      return;
    }
    // The blank shape: the rows stay hidden until it has nearly arrived.
    rows.forEach((r) => { r.style.opacity = 0; });
    const tall = M.spring(L.tall), wide = M.spring(L.wide);
    const rowsIn = { ...M.tween(L.items, "enter"), delay: (i) => M.sec(L.contentDelay + i * L.stagger) };
    langFx.anims = [
      animate(menu, { opacity: [0, 1] }, { duration: 0.06 }),
      animate(menu, { transformPerspective: L.depth, scaleY: [L.from, 1], rotateX: [L.tilt, 0] }, tall),
      animate(menu, { scaleX: [L.from, 1], borderRadius: ["100px", "20px"] }, wide),
      animate(rows, { opacity: [0, 1], filter: [`blur(${L.itemBlur}px)`, "blur(0px)"] }, rowsIn),
    ];
  }
  function playLangOut(menu) {
    const L = M.MOMENTS.lang, rows = langRows(menu);
    langFx.closing = true;
    langFx.anims.forEach((a) => a.stop());
    const t = M.tween(L.close, L.closeEase), d = t.duration;
    if (M.reduced()) langFx.anims = [animate(menu, { opacity: 0 }, M.tween(L.items))];
    else {
      langFx.anims = [
        animate(rows, { opacity: 0, filter: `blur(${L.itemBlur}px)` }, { ...t, duration: d * 0.4 }), // rows blur away first
        animate(menu, { scaleX: L.from, borderRadius: "100px" }, { ...t, delay: d * 0.2, duration: d * 0.8 }), // narrow …
        animate(menu, { transformPerspective: L.depth, scaleY: L.from, rotateX: L.tilt }, { ...t, delay: d * 0.35, duration: d * 0.65 }), // … then drawn up
        animate(menu, { opacity: 0 }, { duration: d * 0.25, delay: d * 0.75 }),
      ];
    }
    Promise.all(langFx.anims.map((a) => a.finished)).then(() => {
      if (!langFx.closing) return;
      langFx.closing = false; menu.hidden = true;
      // The button takes the menu in with a small jelly wobble.
      if (!M.reduced()) animate($("globeBtn"), { scaleY: [L.absorbScale, 1], scaleX: [2 - L.absorbScale, 1] }, M.spring(L.absorb));
    });
  }
  function spinGlobe() { // one slow turn, quiet enough to feel rather than notice
    if (M.reduced()) return;
    const H = M.MOMENTS.header;
    animate($("globeIco"), { transformPerspective: H.spinDepth, rotateY: [0, 360] }, M.tween(H.spin, H.spinEase));
  }
  function playWave() {
    if (M.reduced()) return;
    if (!$("waveIco")) return; // the About v16 layout has no wave; kept so the tuning panel still works if it comes back
    const H = M.MOMENTS.header, a = H.waveAngle;
    animate($("waveIco"), { rotate: [0, a, -a * 0.5, a, -a * 0.3, a * 0.6, 0] }, { ...M.tween(H.wave), delay: M.sec(H.waveDelay) });
  }

  // ---------- events ----------
  document.addEventListener("click", (e) => {
    const el = e.target.closest("button, [data-edit], .lang-item");
    const insideMenu = e.target.closest("#langMenu, #globeBtn");
    const insideTip = e.target.closest("#tip, #notesBtn");
    if (S.lang && !insideMenu) { S.lang = false; render(); if (!el) return; }
    if (S.notes && !insideTip && !e.target.closest("#sheetLayer")) {
      if (!el) { closeNotes(); return; }       // a tap on empty space: fold the notes away
      S.notes = false; renderConvert();        // a tap on something else: that action goes ahead now
    }
    if (!el) return;

    if (el.dataset.edit) return openSheet(el.dataset.edit);
    if (el.dataset.tab) { S.tab = el.dataset.tab; S.notes = false; render(); $("phone").querySelector(".views").scrollTop = 0; return; }
    if (el.dataset.mkt) { toggleMkt(el.dataset.mkt); return; }
    if (el.dataset.key) return key(el.dataset.key);
    // In the edit sheet these say what the typed number means. They never convert it:
    // 1,200 stays 1,200 whether it's sq ft or m²; conversion happens only in the answer card.
    if (el.dataset.unit) { S.unit = el.dataset.unit; renderConvert(); updateEditSheet(); return; }
    if (el.dataset.mode) { S.mode = el.dataset.mode; renderConvert(); updateEditSheet(); return; }
    if (el.dataset.period) { S.period = el.dataset.period; renderConvert(); updateEditSheet(); return; }
    if (el.dataset.pick) return pick(el.dataset.pick);
    if (el.dataset.themeSet) { prefs.theme = el.dataset.themeSet; savePrefs(); applyTheme(); renderAbout(); return; }

    switch (el.id) {
      case "logoBtn": S.tab = S.tab === "about" ? "convert" : "about"; S.notes = false; render(); views().scrollTop = 0; return; // like the tabs: start at the top
      case "globeBtn": S.lang = !S.lang; render(); return;
      case "prefHead": case "discHead": toggleSection(el); return;
      case "tipsSwitch": prefs.tips = !prefs.tips; S.notes = false; savePrefs(); renderAbout(); return; // Convert redraws without the ⓘ when you go back
      case "emailLink": FB.email = true; syncComposer(); $("fbEmail").focus(); return;
      case "emailClose": FB.email = false; $("fbEmail").value = ""; FB.error = ""; syncComposer(); $("fbText").focus(); return;
      case "notesBtn":
        if (S.notes) { closeNotes(); return; }
        if (notesFx.busy) return;
        notesFx.scrollBack = views().scrollTop;
        S.notes = true; renderConvert(); playNotesOpen();
        // On a short phone the panel opens below the fold: bring all of it into view.
        return;
      case "tipOk": closeNotes(() => $("notesBtn")?.focus({ preventScroll: true })); return;
      case "doneBtn": case "closeBtn": closeSheet(); return;
      case "clearBtn":
        S.buf = "";
        if (S.sheet === "area") S.area = null; else S.rent = null;
        renderConvert(); updateEditSheet(); return;
      case "swapBtn": swap(); return;
      case "copyBtn": copy(); return;
      case "restoreBtn": restoreQuote(); return;
    }
  });
  $("scrim").addEventListener("click", closeSheet);
  document.addEventListener("input", (e) => {
    if (e.target.id === "mktSearch") { S.mktQuery = e.target.value; renderMarkets(); }
    if (e.target.id === "fbText" || e.target.id === "fbEmail") { FB.error = ""; syncComposer(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (S.notes && !S.sheet && !S.lang) { closeNotes(() => $("notesBtn")?.focus({ preventScroll: true })); return; }
      const had = S.sheet; S.notes = false; S.lang = false;
      if (had) closeSheet(); else render();
      return;
    }
    if ((S.sheet === "area" || S.sheet === "rent") && !(e.target.closest && e.target.closest("input"))) {
      if (e.target.closest && e.target.closest("button") && e.key === "Enter") return; // let a focused button act
      if (/^[0-9.]$/.test(e.key)) key(e.key);
      else if (e.key === "Backspace") key("back");
      else if (e.key === "Enter") closeSheet();
    }
  });

  function swap() {
    const oldFrom = S.from, oldTo = S.to;
    if (S.rent != null) S.rent = +convertRentTo(oldFrom, oldTo).toFixed(2);
    if (S.area != null) S.area = +((S.area * UNITS[S.unit].sqm) / UNITS[byId[oldTo].unit].sqm).toFixed(1);
    S.from = oldTo; S.to = oldFrom; S.unit = byId[S.from].unit; S.period = byId[S.from].period; S.notes = false; S.kept = null;
    if (S.rent != null && decimalsFor(byId[S.from].currency) === 0) S.rent = Math.round(S.rent);
    renderConvert();
    playSwap();
  }

  // ---------- motion moment 4: swap markets ----------
  let swapTurn = 0; // the arrows keep turning the same way, half a round per swap
  function playSwap() {
    const W = M.MOMENTS.swap, fade = M.tween(W.fade, "enter");
    const figures = [...$("sentence").querySelectorAll(".tok"), ...$("answerWrap").querySelectorAll(".answer-head .chip, .big-num, .big-unit, .extras")];
    if (M.reduced()) { animate(figures, { opacity: [0, 1] }, fade); return; }
    swapTurn += 180;
    animate($("swapIco"), { rotate: swapTurn }, M.spring(W.turn));
    animate(figures, { opacity: [0, 1], y: [W.y, 0], filter: M.blurFrom() }, fade);
  }

  // ---------- motion moment 6: the notes panel ----------
  // Opening grows the panel under the card while the page scrolls just enough to show all of it.
  // Closing runs the same spring backwards: the panel folds away and the page slides back to
  // where it was before the notes opened. One value drives both, so they stay in step.
  const notesFx = { busy: false, scrollBack: 0 };
  // One progress value p (0 closed … 1 open) drives everything, so nothing drifts out of step:
  // the clip's height, the panel sliding out from under the card (its bottom edge always shows,
  // so the text is never wiped line by line), and the page's scroll position.
  function drawNotes(clip, tip, h, p) {
    const q = Math.max(0, Math.min(1, p));
    clip.style.height = h * q + "px";
    tip.style.transform = `translateY(${-h * (1 - q)}px)`;
  }
  function playNotesOpen() {
    const clip = $("tipClip"), tip = $("tip"), v = views(), N = M.MOMENTS.notes;
    if (!clip) return;
    const h = clip.getBoundingClientRect().height, start = v.scrollTop;
    const top = clip.getBoundingClientRect().top - v.getBoundingClientRect().top + start;
    const target = Math.max(start, Math.min(top + h + 16 - v.clientHeight, v.scrollHeight - v.clientHeight));
    if (M.reduced()) { v.scrollTop = target; animate(clip, { opacity: [0, 1] }, M.tween(N.fade)); return; }
    drawNotes(clip, tip, h, 0);
    animate(tip, { opacity: [0, 1], filter: M.blurFrom() }, M.tween(N.fade, "enter"));
    animate(0, 1, { ...M.spring(N.open), onUpdate: (p) => { drawNotes(clip, tip, h, p); v.scrollTop = start + (target - start) * Math.min(1, p); } })
      .finished.then(() => { if (clip.isConnected) { clip.style.height = ""; tip.style.transform = ""; } });
  }
  function closeNotes(after) {
    const clip = $("tipClip"), tip = $("tip"), v = views(), N = M.MOMENTS.notes;
    if (notesFx.busy) return;
    const finish = () => { notesFx.busy = false; S.notes = false; renderConvert(); after?.(); };
    if (!clip) return finish();
    const h = clip.getBoundingClientRect().height, start = v.scrollTop;
    const target = Math.max(0, Math.min(notesFx.scrollBack, v.scrollHeight - h - v.clientHeight));
    if (M.reduced()) { finish(); v.scrollTop = target; return; }
    notesFx.busy = true;
    const btn = $("notesBtn"); btn?.classList.remove("is-on"); btn?.setAttribute("aria-expanded", "false");
    // The panel fades over the first part of the trip, so it is gone before it would meet the card.
    animate(tip, { opacity: 0, filter: `blur(${M.TOKENS.blur}px)` }, M.tween(N.fade, "standard"));
    animate(1, 0, { ...M.tween(N.close, N.closeEase), onUpdate: (p) => { drawNotes(clip, tip, h, p); v.scrollTop = target + (start - target) * p; } })
      .finished.then(finish);
  }

  // "Copied" only when the clipboard took it; the label is a live region, so it is read out.
  async function copy() {
    if ($("copyBtn").disabled) return;
    const text = copyText();
    let ok = true;
    // The Clipboard API exists only on https and localhost. On the Wi-Fi preview link
    // (http://192.168.…) it is missing, so fall back to the older select-and-copy route,
    // which still works there because it runs inside the tap.
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); } catch { ok = legacyCopy(text); }
    } else ok = legacyCopy(text);
    showCopied(ok);
  }
  function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.readOnly = true; // readOnly: no keyboard pops up on iPhone
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;font-size:16px";
    document.body.append(ta);
    ta.select(); ta.setSelectionRange(0, text.length); // iOS needs the explicit range
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    // Give focus back only to keyboard users, who need to know where they are. Refocusing after
    // a tap made the browser draw the blue focus ring on Copy and leave it there.
    if (lastInputKeyboard) $("copyBtn").focus({ preventScroll: true });
    else document.activeElement?.blur?.();
    return ok;
  }
  let lastInputKeyboard = false;
  document.addEventListener("keydown", () => { lastInputKeyboard = true; }, true);
  document.addEventListener("pointerdown", () => { lastInputKeyboard = false; }, true);

  // ---------- motion moment 3: Copy result → Copied ----------
  let copyTimer;
  function showCopied(ok) {
    const C = M.MOMENTS.copy, icon = $("copyIco"), label = $("copyLabel");
    label.textContent = ok ? "Copied" : "Couldn’t copy. Try again";
    $("copyIcon").setAttribute("href", ok ? "#i-check" : "#i-copy");
    $("copyBtn").classList.toggle("is-copied", ok); // dark pill turns white with a dark outline
    const fade = M.tween(C.labelFade, "enter");
    if (M.reduced() || !ok) animate([icon, label], { opacity: [0, 1] }, fade);
    else {
      animate(label, { opacity: [0, 1], y: [C.labelY, 0], filter: M.blurFrom() }, fade);
      animate(icon, { opacity: [0, 1], scale: [C.popFrom, 1] }, { ...M.spring(C.pop), opacity: fade });
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      label.textContent = "Copy result"; $("copyIcon").setAttribute("href", "#i-copy"); $("copyBtn").classList.remove("is-copied");
      animate([icon, label], { opacity: [0, 1] }, M.tween(C.labelFade));
    }, C.hold);
  }
  // The button squashes a little under a finger and springs back on release.
  function pressCopy(down) {
    if (M.reduced() || (down && $("copyBtn").disabled)) return;
    const C = M.MOMENTS.copy;
    animate($("copyBtn"), { scale: down ? C.pressScale : 1 }, M.spring(C.press));
  }
  $("copyBtn").addEventListener("pointerdown", () => pressCopy(true));
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) $("copyBtn").addEventListener(ev, () => pressCopy(false));

  // ---------- replay hooks for the dev tuning panel ----------
  const DEMO = { from: "uk", to: "cn", area: 1200, unit: "sqft", rent: 85, period: "year" };
  const hasAnswer = () => { const R = result(); return R.rentTo != null || R.areaTo != null || R.totalMonthTo != null; };
  function showConvert() { // back to a calm Convert screen with an answer on it
    if (S.sheet || !$("sheetLayer").hidden) { stopSheetFx(); sheetFx.closing = false; S.sheet = null; $("sheetLayer").hidden = true; $("sheetLayer").style.pointerEvents = ""; $("sheet").innerHTML = ""; }
    S.tab = "convert"; S.lang = false; S.notes = false;
    if (!hasAnswer()) Object.assign(S, DEMO);
  }
  let replayTimer;
  M.replay.answer = () => {
    showConvert();
    answerFx.shown = false;
    $("copyBtn").disabled = true; void $("copyBtn").offsetWidth; // so the Copy fill plays too
    render();
  };
  M.replay.sheet = (holdMs) => {
    showConvert(); render();
    openSheet("area");
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { if (S.sheet === "area") closeSheet(); }, holdMs);
  };
  M.replay.copy = () => {
    showConvert(); render();
    pressCopy(true);
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { pressCopy(false); showCopied(true); }, M.TOKENS.duration.fast);
  };
  M.replay.swap = () => { showConvert(); render(); swap(); };
  // Types 12,500 into a fresh Area sheet, one key at a time, then deletes the last digit.
  M.replay.typing = () => {
    showConvert(); render();
    const keep = S.area; openSheet("area"); clearTimeout(replayTimer);
    const steps = ["clear", "1", "2", "5", "0", "0", "back"]; let i = 0;
    const next = () => {
      if (S.sheet !== "area" || i >= steps.length) { if (S.sheet === "area" && keep != null) { S.buf = rawNum(keep); S.area = keep; renderConvert(); updateEditSheet(); } return; }
      const k = steps[i++];
      if (k === "clear") { S.buf = ""; S.area = null; renderConvert(); updateEditSheet(); } else key(k);
      replayTimer = setTimeout(next, i === steps.length ? 900 : 260);
    };
    replayTimer = setTimeout(next, 450);
  };
  M.replay.shake = () => {
    showConvert(); render(); openSheet("area"); clearTimeout(replayTimer);
    const keep = S.area;
    const set = (v) => { S.buf = v == null ? "" : rawNum(v); S.area = v; renderConvert(); updateEditSheet(); };
    replayTimer = setTimeout(() => { set(1234567890); setTimeout(() => key("1"), 350); setTimeout(() => { if (S.sheet === "area") set(keep); }, 1300); }, 450);
  };
  M.replay.tabs = (holdMs) => {
    showConvert(); render();
    S.tab = "markets"; render();
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { S.tab = "convert"; render(); }, holdMs);
  };
  M.replay.notes = (holdMs) => {
    showConvert(); render(); views().scrollTop = 0;
    if (!$("notesBtn")) return;
    notesFx.scrollBack = 0; S.notes = true; renderConvert(); playNotesOpen();
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => closeNotes(), holdMs);
  };
  M.replay.about = () => { // leave About quietly, then open it again: ruler tilt + wave
    if (S.tab === "about") { S.tab = "convert"; render(); }
    S.sheet = null; S.lang = false; S.tab = "about"; render();
  };
  M.replay.send = () => { // fly the plane without sending anything
    if (S.tab !== "about") { S.sheet = null; S.lang = false; S.tab = "about"; render(); }
    setTimeout(() => flyPlane().then(() => sendBtn.classList.remove("is-flying")), 350);
  };
  M.replay.markets = (holdMs) => {
    if (S.sheet) showConvert();
    if (S.tab !== "markets") { S.tab = "markets"; S.lang = false; render(); }
    const id = S.openMkt || "au";
    if (S.openMkt) toggleMkt(id); // close the open row first
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { toggleMkt(id); replayTimer = setTimeout(() => toggleMkt(id), holdMs); }, S.openMkt === null ? 700 : 0);
  };
  M.replay.globe = (holdMs) => {
    S.lang = false; render(); S.lang = true; render();
    clearTimeout(replayTimer);
    replayTimer = setTimeout(() => { S.lang = false; render(); }, holdMs);
  };


  // ---------- About: preferences, disclaimer, feedback (Figma "About v16") ----------
  const THEME_NAME = { auto: "Auto", light: "Light", dark: "Dark" };
  function renderAbout() {
    $("prefHint").textContent = [THEME_NAME[prefs.theme], prefs.home && CHIP[prefs.home], !prefs.tips && "Tips off"].filter(Boolean).join(" · ");
    $("homeNote").textContent = prefs.home ? "Convert opens with this as the From market." : "Convert opens with the market you used last.";
    $("homeMarket").classList.toggle("is-empty", !prefs.home);
    $("tipsSwitch").setAttribute("aria-checked", prefs.tips);
    document.querySelectorAll("[data-theme-set]").forEach((b) => { const on = b.dataset.themeSet === prefs.theme; b.classList.toggle("is-on", on); b.setAttribute("aria-checked", on); });
    $("homeMarket").value = prefs.home;
    $("discHint").textContent = FX.date ? `Rates ${FX.date}` : "Approx. rates";
    $("discRates").textContent = FX.date ? `Rates are mid-market, updated ${FX.dateLong}.` : "Rates are approximate until live rates load.";
    syncComposer();
  }
  $("homeMarket").innerHTML = `<option value="">None</option>` + [...MARKETS].sort((a, b) => a.name.localeCompare(b.name)).map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
  $("homeMarket").addEventListener("change", (e) => {
    prefs.home = e.target.value; savePrefs(); renderAbout();
    if (S.area == null && S.rent == null) applyHome(); // nothing typed yet: Convert switches now; otherwise from the next launch
  });
  function toggleSection(head) {
    const box = head.closest(".toggle"), open = !box.classList.contains("is-open");
    box.classList.toggle("is-open", open);
    head.setAttribute("aria-expanded", open);
    box.querySelector(".toggle-clip").inert = !open;
  }

  // Feedback goes to a Supabase table that accepts new rows and lets no one read them (supabase/feedback.sql).
  // With url left empty, Send is simulated and logged instead.
  const FEEDBACK = { url: "https://oqqxqknchremdleuiges.supabase.co", key: "sb_publishable_Ljyyr6fFBWgJX1NDS5Pwqg_Aq4pqyq_" }; // publishable: safe to ship
  const FB = { email: false, sending: false, error: "" };
  const sendBtn = $("sendBtn");
  function syncComposer() {
    const text = $("fbText"), hasText = text.value.trim() !== "", typing = hasText || FB.email;
    $("composer").classList.toggle("is-typing", typing);
    $("composerActions").hidden = !typing;
    const home = typing ? $("composerActions") : $("composerRow");
    if (sendBtn.parentElement !== home) home.appendChild(sendBtn); // the arrow drops to the row below once you type
    sendBtn.disabled = !hasText || FB.sending;
    $("emailField").hidden = !FB.email;
    $("emailLink").hidden = FB.email;
    const note = $("composerNote");
    note.hidden = !FB.email && !FB.error;
    note.textContent = FB.error || "I’ll reply to this address.";
    note.classList.toggle("is-error", !!FB.error);
    text.style.height = "auto"; if (text.scrollHeight) text.style.height = text.scrollHeight + "px"; // grows with the text (not while About is hidden)
  }
  async function sendFeedback(payload) {
    if (!FEEDBACK.url) { console.info("[feedback] Supabase isn’t connected yet. Would send:", payload); await new Promise((r) => setTimeout(r, 500)); return; }
    const headers = { apikey: FEEDBACK.key, "Content-Type": "application/json", Prefer: "return=minimal" };
    if (!FEEDBACK.key.startsWith("sb_")) headers.Authorization = `Bearer ${FEEDBACK.key}`; // legacy anon JWT keys also want this
    const r = await fetch(`${FEEDBACK.url.replace(/\/$/, "")}/rest/v1/feedback`, { method: "POST", headers, body: JSON.stringify(payload) });
    if (!r.ok) throw new Error("feedback " + r.status);
  }
  $("composer").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = $("fbText"), email = $("fbEmail"), message = text.value.trim();
    if (!message || FB.sending) return;
    if (FB.email && email.value.trim() && !email.checkValidity()) { FB.error = "Check the email address."; syncComposer(); email.focus(); return; }
    FB.sending = true; FB.error = ""; syncComposer();
    const flight = flyPlane(); // the plane leaves on the tap, while the note travels
    try {
      const sent = $("fbWebsite").value ? Promise.resolve() // bots fill every field; people never see this one
        : sendFeedback({ message, email: (FB.email && email.value.trim()) || null, app_version: "v13", from_market: S.from, to_market: S.to });
      await Promise.all([sent, flight]);
      text.value = ""; email.value = ""; FB.email = false; FB.sending = false;
      showSent();
    } catch {
      await flight;
      FB.sending = false; FB.error = "Couldn’t send. Check your connection and try again."; syncComposer();
    }
    sendBtn.classList.remove("is-flying");
  });
  function showSent() { // a thank-you in place of the box, then back to an empty box
    const parts = ["composerRow", "emailField", "composerActions"].map($);
    parts.forEach((p) => (p.hidden = true));
    const thanks = $("composerSent"); thanks.hidden = false;
    if (!M.reduced()) animate(thanks, { opacity: [0, 1], filter: [`blur(${M.TOKENS.blur}px)`, "blur(0px)"] }, M.tween(M.MOMENTS.send.thanks, "enter"));
    setTimeout(() => { thanks.hidden = true; $("composerRow").hidden = false; syncComposer(); }, 3500);
  }

  // ---------- motion moment 11: a paper plane carries the note up into the title ----------
  // One cubic curve from the arrow to just past the title's last letter. Motion drives a 0→1
  // progress; the plane sits on the curve and turns with it, and the trail is the stretch of the
  // same curve just behind it, so the two can never drift apart.
  function flyPlane() {
    const F = M.MOMENTS.send;
    animate(sendBtn, { scale: [F.pressScale, 1] }, M.spring(F.press));
    if (M.reduced()) return Promise.resolve();
    const phone = $("phone").getBoundingClientRect(), b = sendBtn.getBoundingClientRect();
    const title = document.querySelector(".about-title"), range = document.createRange();
    range.selectNodeContents(title);
    const rects = range.getClientRects(), last = rects[rects.length - 1] || title.getBoundingClientRect();
    const p0 = { x: b.left + b.width / 2 - phone.left, y: b.top + b.height / 2 - phone.top };
    const p3 = { x: last.right - phone.left + 6, y: last.top + last.height / 2 - phone.top };
    // Out to the left as it lifts off, then round to the right into the last word. (Swinging right
    // ran off the edge of a 375px phone: the arrow and the title both end near the right margin.)
    const rise = p0.y - p3.y;
    const p1 = { x: p0.x - F.arc, y: p0.y - rise * 0.45 };
    const p2 = { x: p3.x - F.arc * 1.6, y: p3.y + rise * 0.2 };
    const at = (t) => { const u = 1 - t; return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
      dx: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
      dy: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y) }; };
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "flight"); svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<path class="trail" pathLength="1" d="M${p0.x},${p0.y} C${p1.x},${p1.y} ${p2.x},${p2.y} ${p3.x},${p3.y}"/>
      <g class="plane"><g transform="translate(${-F.size / 2},${-F.size / 2}) scale(${F.size / 24})"><path class="plane-line" d="M21 3 3 10.5l7 3 3 7.5z"/><path class="plane-line" d="M21 3 10 13.5"/></g></g>`;
    $("phone").appendChild(svg);
    const trail = svg.querySelector(".trail"), plane = svg.querySelector(".plane");
    sendBtn.classList.add("is-flying"); // the arrow hands over to the plane
    const draw = (t) => {
      const p = at(t), angle = Math.atan2(p.dy, p.dx) * 180 / Math.PI + 45; // the drawing points up-right (-45°)
      const k = F.endScale + (1 - F.endScale) * (1 - t);
      const fade = t < F.fadeFrom ? 1 : Math.max(0, 1 - (t - F.fadeFrom) / (1 - F.fadeFrom));
      plane.setAttribute("transform", `translate(${p.x},${p.y}) rotate(${angle}) scale(${k})`);
      plane.style.opacity = fade;
      const a = Math.max(0, t - F.trail);              // the trail: just the stretch behind the plane
      trail.style.strokeDasharray = `${t - a} 2`; trail.style.strokeDashoffset = -a;
      trail.style.opacity = 0.45 * fade;
    };
    draw(0);
    return animate(0, 1, { ...M.tween(F.fly, F.flyEase), onUpdate: draw }).finished.then(() => svg.remove());
  }
  syncComposer();

  // ---------- live exchange rates ----------
  (async () => {
    try {
      const r = await fetch("https://open.er-api.com/v6/latest/USD");
      const j = await r.json();
      if (j.result !== "success") throw 0;
      const rates = {}; for (const c of Object.keys(FX_FALLBACK.rates)) rates[c] = j.rates[c] ?? FX_FALLBACK.rates[c];
      const when = new Date(j.time_last_update_unix * 1000);
      FX = { rates, live: true, date: when.toLocaleDateString("en-GB", { day: "numeric", month: "short" }), dateLong: when.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) };
      try { localStorage.setItem(FX_KEY, JSON.stringify(FX)); } catch { /* not saved */ }
      render();
    } catch { /* keep fallback rates */ }
  })();

  // ?demo fills in the UK → China quote from the Figma screens.
  if (new URLSearchParams(location.search).has("demo")) Object.assign(S, DEMO);
  render();
  // The tuning panel exists only in development (see motion/tokens.js); it is never loaded otherwise.
  if (M.isDev) import("./dev/panel.js").catch((e) => console.warn("Motion panel didn’t load", e));
})();
