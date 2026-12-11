// Lease Convert v13 · motion tokens. The one place animation timing lives.
//
// Every animation reads from here: JS animations through the helpers at the bottom,
// CSS animations through the --m-* custom properties that applyCSS() writes on :root.
// No component hardcodes a duration, easing or spring.
//
// Units: durations and spring visual durations are in milliseconds (the helpers convert
// to Motion's seconds). Easings are cubic-bezier control points [x1, y1, x2, y2].
// Springs use Motion's visualDuration + bounce: visualDuration is roughly how long the
// spring takes to look settled; bounce is 0 (no overshoot) to 1 (very springy).
//
// A moment's setting either points at a global token by name ({ use: "gentle" }) or
// overrides it with its own value ({ use: "custom", custom: … }), so one moment can be
// tuned without moving the rest.
//
// In development, the tuning panel (dev/panel.js) edits these values live and keeps them
// in localStorage. Production never reads localStorage: it always runs the values below.
// To bake tuned values in, paste the panel's Export into TOKENS and MOMENTS.
(() => {
  const TOKENS = {
    duration: { fast: 150, base: 250, slow: 450 },
    easing: {
      standard: [0.4, 0, 0.2, 1],   // things changing in place
      enter: [0.22, 1, 0.36, 1],    // arriving: fast start, long soft landing
      exit: [0.4, 0, 1, 1],         // leaving: gentle start, quick finish
    },
    spring: {
      snappy: { visualDuration: 320, bounce: 0.08 }, // sheets, presses: quick, barely any overshoot
      gentle: { visualDuration: 500, bounce: 0.1 },  // content arriving: long, calm settle
      bouncy: { visualDuration: 380, bounce: 0.45 }, // small confirmations: a visible pop
    },
    blur: 4, // px: things arriving come into focus from this soft blur, which reads calmer than a plain fade
  };

  const MOMENTS = {
    // 1. The answer card replaces the empty card for the first time.
    answer: {
      rise: { use: "gentle", custom: { visualDuration: 420, bounce: 0.15 } }, // the card's upward travel
      fade: { use: "base", custom: 250 },        // the card's opacity
      y: 13,                                     // px the card rises from
      stagger: 60,                               // ms before the Area / Total row follows
      copyFill: { use: "base", custom: 250 },    // Copy button: grey outline → dark fill
    },
    // 2. The edit and market sheets.
    sheet: {
      open: { use: "snappy", custom: { visualDuration: 280, bounce: 0.1 } },
      scrim: { use: "base", custom: 250 },       // the dim layer fading in
      close: { use: "fast", custom: 150 },       // sheet and scrim leaving
      closeEase: { use: "exit", custom: [0.4, 0, 1, 1] },
    },
    // 3. Copy result → Copied.
    copy: {
      pop: { use: "bouncy", custom: { visualDuration: 380, bounce: 0.45 } }, // the check icon
      popFrom: 0.73,                             // scale the check icon pops from
      labelY: 4,                                 // px the "Copied" label rises from
      labelFade: { use: "fast", custom: 150 },
      press: { use: "snappy", custom: { visualDuration: 280, bounce: 0.1 } },
      pressScale: 0.93,                          // how far the button squashes under a finger
      hold: 1800,                                // ms "Copied" stays before it turns back
    },
    // 4. Swap markets: the arrows turn half a round, the figures settle in from just below.
    swap: {
      turn: { use: "snappy", custom: { visualDuration: 280, bounce: 0.1 } },
      fade: { use: "base", custom: 250 },
      y: 6,                                      // px the swapped figures rise from
    },
    // 5. Switching tabs: the grey bubble slides to the new tab; the page slides in from that side.
    tabs: {
      bubble: { use: "snappy", custom: { visualDuration: 280, bounce: 0.1 } },
      slide: { use: "gentle", custom: { visualDuration: 420, bounce: 0.15 } },
      fade: { use: "base", custom: 250 },
      x: 16,                                     // px the new page slides in from
    },
    // 6. "Before you quote, check": grows open under the card and the page scrolls to show it;
    //    closing reverses both, back to where the page was.
    //    The panel slides out from under the card and back in, so its text is never wiped line by line.
    notes: {
      open: { use: "custom", custom: { visualDuration: 380, bounce: 0 } }, // 20% quicker after the phone test (11 Dec)
      close: { use: "custom", custom: 450 },     // slower than most exits: the whole page travels back
      closeEase: { use: "standard", custom: [0.4, 0, 0.2, 1] }, // eases in and out: no sudden start, soft landing
      fade: { use: "base", custom: 250 },
    },
    // 7. Header icons and the About hello.
    header: {
      tilt: { use: "custom", custom: { visualDuration: 650, bounce: 0.35 } }, // ruler while About is open
      tiltAngle: 45,
      spin: { use: "custom", custom: 800 },     // globe: one slow turn around its axis as the language menu opens
      spinEase: { use: "standard", custom: [0.4, 0, 0.2, 1] },
      spinDepth: 120,                            // px of perspective: lower looks more 3D
      wave: { use: "custom", custom: 1100 },     // 👋 waves once when About opens
      waveAngle: 16,
      waveDelay: 150,                            // ms after the page arrives
    },
    // 8. Typing a number in the Area / Rent sheet: each new digit rises into place, the others
    //    (and the thousands comma) glide to make room, deleted digits drop away.
    typing: {
      // Cash App style: a new digit pops up from small, a deleted one shrinks away where it stood.
      digit: { use: "custom", custom: { visualDuration: 300, bounce: 0.3 } },
      scaleFrom: 0.5,                            // size a new digit pops from (and a deleted one shrinks to)
      y: 4,                                      // px a new digit rises from
      shift: { use: "snappy", custom: { visualDuration: 320, bounce: 0.08 } }, // digits making room
      gone: { use: "fast", custom: 150 },        // a deleted digit fading away
      keyPress: { use: "snappy", custom: { visualDuration: 320, bounce: 0.08 } },
      keyScale: 0.96,                            // how far a keypad key shrinks under a finger
      keyGlow: { use: "base", custom: 250 },     // the round highlight behind a key fading after release
      shake: 6,                                  // px the figure shakes when it can't take another digit
      shakeTime: { use: "custom", custom: 320 },
      clear: { use: "fast", custom: 150 },       // the Clear button appearing / leaving
    },
    // 9. Markets page rows: the details slide out from under the row and back, like the notes panel.
    markets: {
      open: { use: "custom", custom: { visualDuration: 380, bounce: 0 } }, // matches the notes panel (11 Dec)
      close: { use: "custom", custom: 450 },
      closeEase: { use: "standard", custom: [0.4, 0, 0.2, 1] },
      fade: { use: "base", custom: 250 },
      caret: { use: "snappy", custom: { visualDuration: 320, bounce: 0.08 } },
    },
    // 10. Language menu, modelled on Yiwei's screen recording (11 Dec 2026). Open, ~230ms: a blank
    //     drop comes out from under the globe button, grows tall before wide, tilted so its top is
    //     narrower than its bottom, rounds out into the menu, and only then do the rows come into
    //     focus. Close, ~130ms: the rows blur away first, then the blank shape is drawn back up into
    //     the button, which gives a small jelly wobble as it takes it in.
    lang: {
      tall: { use: "custom", custom: { visualDuration: 220, bounce: 0.2 } },  // height growing out of the button
      wide: { use: "custom", custom: { visualDuration: 300, bounce: 0.25 } }, // width following, a beat behind
      from: 0.2,                                 // size it starts at, relative to full (about the button's size)
      tilt: 28,                                  // degrees the shape leans back in flight: its narrow-top look
      depth: 400,                                // px of perspective for that lean
      contentDelay: 110,                         // ms before the rows start to come into focus
      items: { use: "fast", custom: 150 },       // rows coming into focus
      itemBlur: 6,                               // px the rows blur from
      stagger: 12,                               // ms between rows
      close: { use: "custom", custom: 170 },
      closeEase: { use: "exit", custom: [0.4, 0, 1, 1] },
      absorb: { use: "custom", custom: { visualDuration: 320, bounce: 0.5 } }, // the button's wobble
      absorbScale: 1.1,                          // how tall the button stretches as the menu goes in
    },
    // 11. Sending a note (About): the arrow gives a small press, a paper plane leaves the button,
    //     swings out a little and glides up into the end of the title, shrinking and fading as it
    //     arrives. A short pencil-thin trail follows it and is gone before it lands.
    //     (The plane swings left, not right: on a 375px phone a right swing leaves the screen.)
    send: {
      press: { use: "snappy", custom: { visualDuration: 320, bounce: 0.08 } },
      pressScale: 0.88,                          // how far the send button squashes when tapped
      fly: { use: "custom", custom: 950 },       // the whole flight
      flyEase: { use: "custom", custom: [0.35, 0, 0.15, 1] }, // eases in and out: lifts off gently, glides to a stop
      arc: 34,                                   // px the path swings out to the left before turning in to the word
      trail: 0.32,                               // share of the path the trail covers behind the plane
      size: 24,                                  // px: the plane as it leaves the button (18 read as an arrow)
      endScale: 0.5,                             // size the plane shrinks to as it reaches the title
      fadeFrom: 0.68,                            // point in the flight where the plane starts to fade
      thanks: { use: "base", custom: 250 },      // the thank-you line coming into focus
    },
  };

  // ---------- development only: tuned values from the panel ----------
  const params = new URLSearchParams(location.search);
  const host = location.hostname;
  const privateHost = /^(localhost|127\.0\.0\.1|\[?::1\]?|.+\.local|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(host);
  // ?test hides the panel and ignores tuned values, for usability sessions run off the Mac.
  const isDev = privateHost && !params.has("test");
  const STORE = "lc-motion-tune-v2";
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DEFAULTS = clone({ tokens: TOKENS, moments: MOMENTS });

  // Saved tweaks carry the file values they were made against ("base"). A tweak is kept only
  // while this file still has that same value, so a value changed here always shows up.
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  function merge(into, from, base) { // copy saved values onto the shape above; unknown keys are dropped
    for (const k of Object.keys(into)) {
      if (!(k in from)) continue;
      const a = into[k], b = from[k], was = base ? base[k] : undefined;
      if (a && typeof a === "object" && !Array.isArray(a)) { if (b && typeof b === "object") merge(a, b, was && typeof was === "object" ? was : {}); continue; }
      if (!base || !same(was, a)) continue; // this file changed since the tweak: the file wins
      if (Array.isArray(a)) { if (Array.isArray(b) && b.length === a.length) into[k] = b.slice(); }
      else if (typeof b === typeof a) into[k] = b;
    }
  }
  if (isDev) {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE));
      if (saved && saved.base) { merge(TOKENS, saved.tokens || {}, saved.base.tokens); merge(MOMENTS, saved.moments || {}, saved.base.moments); }
    } catch { /* ignore bad saves */ }
  }

  // ---------- helpers the app calls ----------
  const sec = (ms) => ms / 1000;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A setting is either { use: tokenName } or { use: "custom", custom: value }.
  const pick = (ref, group) => (ref.use === "custom" ? ref.custom : group[ref.use]);
  const dur = (ref) => sec(pick(ref, TOKENS.duration));                      // seconds
  const ease = (ref) => pick(ref, TOKENS.easing).slice();                    // [x1, y1, x2, y2]
  const spring = (ref) => { const s = pick(ref, TOKENS.spring); return { type: "spring", visualDuration: sec(s.visualDuration), bounce: s.bounce }; };
  const blurFrom = () => [`blur(${TOKENS.blur}px)`, "blur(0px)"];
  const tween = (durRef, easeName = "standard") => ({ duration: dur(durRef), ease: ease(typeof easeName === "string" ? { use: easeName } : easeName) });

  const bezier = (e) => `cubic-bezier(${e.join(", ")})`;
  function applyCSS() {
    const r = document.documentElement.style;
    for (const [k, v] of Object.entries(TOKENS.duration)) r.setProperty(`--m-${k}`, v + "ms");
    for (const [k, v] of Object.entries(TOKENS.easing)) r.setProperty(`--m-ease-${k}`, bezier(v));
    r.setProperty("--m-copy-fill", pick(MOMENTS.answer.copyFill, TOKENS.duration) + "ms");
  }
  applyCSS();

  window.LC_MOTION = {
    TOKENS, MOMENTS, DEFAULTS, isDev, STORE,
    sec, reduced, dur, ease, spring, tween, blurFrom, applyCSS,
    save() { if (isDev) localStorage.setItem(STORE, JSON.stringify({ tokens: TOKENS, moments: MOMENTS, base: DEFAULTS })); },
    exportJSON() { return JSON.stringify({ tokens: TOKENS, moments: MOMENTS }, null, 2); },
    replay: {}, // proto.js registers one replay function per moment; the panel's buttons call them
  };
})();
