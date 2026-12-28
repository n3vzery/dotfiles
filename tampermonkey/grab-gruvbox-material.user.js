// ==UserScript==
// @name         grab. Gruvbox Material
// @namespace    nevzery
// @version      3.0.0
// @description  Own colour themes as selectable tiles in Settings, Colours: Gruvbox, Snowy, Sakura, Ocean, Ember, Cyber. Dark theme only, no grab+ unlock.
// @match        https://grabdot.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // Own palettes over the same CSS variables grab itself uses for its
  // colour rooms, so every surface follows: cards, player bar,
  // switches, seek bar, wordmark, toasts, lyrics wash.
  const THEMES = {
    gruvbox: {
      name: 'Gruvbox', bg: '#141617', lo: '#101213', panel: '#1b1d1e',
      raised: '#202324', bar: '#242728', text: '#d4be98', secondary: '#a89984',
      echo: '#665c54', accent: '#e78a4e', accentHi: '#eda76a', accentLo: '#c96f3b',
      onAccent: '#141617', ok: '#a9b665', light: '#ebdbb2',
      iri1: '#d8a657', iri2: '#ebdbb2', files1: '#3c3836', files2: '#32302f',
      chip: '#2a2c2d', tileBg: '#141617', tileInk: '#d4be98', tileDot: '#e78a4e',
    },
    snowy: {
      name: 'Snowy', bg: '#101820', lo: '#0c1219', panel: '#16222d',
      raised: '#1c2c3a', bar: '#223242', text: '#e9f2f8', secondary: '#a9c0d1',
      echo: '#4d6478', accent: '#7fd4ff', accentHi: '#a8e4ff', accentLo: '#4fb3e0',
      onAccent: '#0d1b26', ok: '#8fd6b4', light: '#f4faff',
      iri1: '#bfe6ff', iri2: '#ffffff', files1: '#2b4356', files2: '#22384a',
      chip: '#26384a', tileBg: '#eaf4fb', tileInk: '#274b63', tileDot: '#57bfe8',
    },
    sakura: {
      name: 'Sakura', bg: '#1a1218', lo: '#140d12', panel: '#241820',
      raised: '#2d1f29', bar: '#352633', text: '#f6dfe9', secondary: '#c9a3b6',
      echo: '#6e4a5c', accent: '#ff8fb3', accentHi: '#ffb0c8', accentLo: '#e06a90',
      onAccent: '#2a121e', ok: '#9fd6ae', light: '#fff2f7',
      iri1: '#ffc7da', iri2: '#ffe3ee', files1: '#4a2f3d', files2: '#3d2733',
      chip: '#382631', tileBg: '#2a1a22', tileInk: '#f6dfe9', tileDot: '#ff8fb3',
    },
    ocean: {
      name: 'Ocean', bg: '#0c1622', lo: '#09111a', panel: '#122334',
      raised: '#183044', bar: '#1e3a52', text: '#dceef8', secondary: '#9dbfd6',
      echo: '#3d5a73', accent: '#38b6e3', accentHi: '#6ccdf2', accentLo: '#1f96c4',
      onAccent: '#08202f', ok: '#5fd0b8', light: '#eef8ff',
      iri1: '#8fd8f2', iri2: '#cdeffb', files1: '#1f4258', files2: '#18364a',
      chip: '#1d3448', tileBg: '#0d2233', tileInk: '#dceef8', tileDot: '#38b6e3',
    },
    ember: {
      name: 'Ember', bg: '#1c1210', lo: '#150d0b', panel: '#281a16',
      raised: '#33221c', bar: '#3e2a22', text: '#f8e3d3', secondary: '#cda58e',
      echo: '#73503f', accent: '#ff8a5c', accentHi: '#ffa87f', accentLo: '#e06a3d',
      onAccent: '#2c140a', ok: '#b5c97a', light: '#fff4ea',
      iri1: '#ffc49b', iri2: '#ffe0c7', files1: '#4d3226', files2: '#40281e',
      chip: '#3a2820', tileBg: '#2a1710', tileInk: '#f8e3d3', tileDot: '#ff8a5c',
    },
    cyber: {
      name: 'Cyber', bg: '#0e0e18', lo: '#0a0a12', panel: '#161626',
      raised: '#1e1e32', bar: '#262640', text: '#e6e6ff', secondary: '#a5a5cc',
      echo: '#4a4a73', accent: '#00e5ff', accentHi: '#66f0ff', accentLo: '#00b8cc',
      onAccent: '#06222a', ok: '#69f0ae', light: '#f2f2ff',
      iri1: '#ff6ee7', iri2: '#b8f4ff', files1: '#2c2c4d', files2: '#23233f',
      chip: '#26263d', tileBg: '#10101e', tileInk: '#e6e6ff', tileDot: '#00e5ff',
    },
  };

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

  function themeCss(key, t) {
    const root = `html[data-theme="dark"][data-custom-theme="${key}"]`;
    return `
${root} {
  --sh-rgb: ${rgb(t.lo)} !important;
  --dim-rgb: ${rgb(t.lo)} !important;
  --rm-w: ${t.light} !important;
  --rm-w-rgb: ${rgb(t.light)} !important;
  --rm-glow: ${t.bg}99 !important;
  --rm-l: ${t.text} !important;
  --rm-le: ${t.secondary} !important;
  --rm-l-rgb: ${rgb(t.text)} !important;
  --color-pink: ${t.bg} !important;
  --color-pink-lo: ${t.lo} !important;
  --color-echo: ${t.echo} !important;
  --color-ink: ${t.text} !important;
  --color-milk: ${t.panel} !important;
  --color-hot: ${t.accent} !important;
  --color-snow: ${t.raised} !important;
  --color-ok: ${t.ok} !important;
  --ink-rgb: ${rgb(t.text)} !important;
  --milk-rgb: ${rgb(t.panel)} !important;
  --pink-rgb: ${rgb(t.bg)} !important;
  --echo-rgb: ${rgb(t.echo)} !important;
  --hot-rgb: ${rgb(t.accent)} !important;
  --hot-hi: ${t.accentHi} !important;
  --hot-lo: ${t.accentLo} !important;
  --rm-hot-fg: ${t.onAccent} !important;
  --rm-hot-fg-rgb: ${rgb(t.onAccent)} !important;
  --rm-card: ${t.raised} !important;
  --rm-card-rgb: ${rgb(t.raised)} !important;
  --rm-card-fg: ${t.text} !important;
  --rm-card-fg-rgb: ${rgb(t.text)} !important;
  --rm-bar: ${t.bar} !important;
  --rm-bar-rgb: ${rgb(t.bar)} !important;
  --rm-bar-fg: ${t.text} !important;
  --rm-bar-fg-rgb: ${rgb(t.text)} !important;
  --rm-page: ${t.bg} !important;
  --rm-page-rgb: ${rgb(t.bg)} !important;
  --f-l: ${rgb(t.text)} !important;
  --f-d: ${rgb(t.bg)} !important;
  --f-paper: ${t.text} !important;
  --f-night: ${t.bg} !important;
  --f-night-rgb: ${rgb(t.bg)} !important;
  --f-sh: ${rgb(t.bg)} !important;
  --f-sheet: ${t.panel} !important;
  --f-chip: ${t.chip}c7 !important;
  --likes-bg: linear-gradient(150deg, ${t.accentHi}, ${t.accent} 60%) !important;
  --files-bg: linear-gradient(150deg, ${t.files1}, ${t.files2}) !important;
  --files-fg: ${t.text} !important;
  --iri-1: ${t.iri1} !important;
  --iri-2: ${t.iri2} !important;
  --room: radial-gradient(120% 45% at 50% -12%, ${t.text}12, ${t.text}00 60%), ${t.bg} !important;
  --card-room: radial-gradient(120% 45% at 50% -12%, ${t.text}12, ${t.text}00 60%), ${t.panel} !important;
  --card-ring: ${t.raised} !important;
  color-scheme: dark !important;
}
${root} .tone-fixed:not([data-pal] *) {
  --color-ink: rgb(var(--sh-rgb)) !important;
  --ink-rgb: var(--sh-rgb) !important;
  --color-milk: var(--rm-w) !important;
  --milk-rgb: var(--rm-w-rgb) !important;
  --color-pink: var(--rm-l) !important;
  --pink-rgb: var(--rm-l-rgb) !important;
  --color-echo: var(--rm-le) !important;
}
${root} .bg-hot:not([data-pal] *) {
  --color-milk: var(--rm-hot-fg) !important;
  --color-snow: var(--rm-hot-fg) !important;
  --milk-rgb: var(--rm-hot-fg-rgb) !important;
  --color-pink: var(--rm-page) !important;
  --pink-rgb: var(--rm-page-rgb) !important;
  --color-ink: rgb(var(--sh-rgb)) !important;
  --ink-rgb: var(--sh-rgb) !important;
  color: var(--rm-hot-fg) !important;
}
${root} .card-ink:not(.keep-dark):not([data-pal] *) {
  --color-ink: var(--rm-card) !important;
  --ink-rgb: var(--rm-card-rgb) !important;
  --color-milk: var(--rm-card-fg) !important;
  --milk-rgb: var(--rm-card-fg-rgb) !important;
  --color-pink: var(--rm-page) !important;
  --pink-rgb: var(--rm-page-rgb) !important;
  background-color: var(--rm-card) !important;
  outline: none !important;
}
${root} .card-ink.keep-dark:not([data-pal] *) {
  --color-ink: var(--rm-bar) !important;
  --ink-rgb: var(--rm-bar-rgb) !important;
  --color-milk: var(--rm-bar-fg) !important;
  --milk-rgb: var(--rm-bar-fg-rgb) !important;
  --color-pink: var(--rm-page) !important;
  --pink-rgb: var(--rm-page-rgb) !important;
  background-color: var(--rm-bar) !important;
  outline: none !important;
}
${root} .card-ink:not(.keep-dark):not([data-pal] *) .bg-hot:not([class*="text-"]) {
  color: var(--rm-hot-fg) !important;
}
${root} .bg-hot.text-hot:not([data-pal] *),
${root} .bg-hot:not([data-pal] *) :is(.bg-snow, .bg-milk).text-ink {
  color: var(--color-hot) !important;
}
${root} .over-clip:not([data-pal] *) {
  --color-pink: ${t.bg} !important;
  --color-pink-lo: ${t.lo} !important;
  --color-echo: ${t.echo} !important;
  --color-ink: ${t.text} !important;
  --color-milk: ${t.panel} !important;
  --color-hot: ${t.accent} !important;
  --hot-rgb: ${rgb(t.accent)} !important;
  --hot-hi: ${t.accentHi} !important;
  --hot-lo: ${t.accentLo} !important;
  --rm-hot-fg: ${t.onAccent} !important;
  --rm-hot-fg-rgb: ${rgb(t.onAccent)} !important;
  --ink-rgb: ${rgb(t.text)} !important;
  --milk-rgb: ${rgb(t.panel)} !important;
  --pink-rgb: ${rgb(t.bg)} !important;
  --echo-rgb: ${rgb(t.echo)} !important;
  color: var(--color-ink) !important;
}
${root} .bar-back,
${root} .vol-pop,
${root} .tint-deep,
${root} .tint-deep[style*="--t-hs"],
${root} .card-ink.keep-dark.tint-deep[style*="--t-hs"] {
  background-color: var(--rm-bar) !important;
}
${root} .wash {
  --w-top: color-mix(in oklab, hsl(var(--t-hs) 50%) 20%, var(--rm-page)) !important;
  --w-mid: color-mix(in oklab, hsl(var(--t-hs) 50%) 9%, var(--rm-page)) !important;
}
${root} .head-bar[style*="--t-hs"] {
  background: color-mix(in oklab, hsl(var(--t-hs) 50%) 14%, var(--rm-page)) !important;
}
${root} [data-flow-full] .lyr-deep {
  --on: rgb(var(--f-l)) !important;
  --off: rgb(var(--f-l) / .42) !important;
}
${root} .toast-act {
  color: var(--color-milk) !important;
  background-color: rgb(var(--milk-rgb) / .17) !important;
}
${root} input[type="range"].seek::-webkit-slider-runnable-track {
  background: linear-gradient(90deg, var(--color-hot) var(--p, 0%), rgb(var(--ink-rgb) / .18) var(--p, 0%)) !important;
}
${root} input[type="range"].seek::-webkit-slider-thumb {
  background: var(--color-ink) !important;
}
${root} .wm {
  background-image: linear-gradient(90deg, var(--color-echo), var(--color-hot), var(--color-ink), var(--color-echo)) !important;
}
`;
  }

  const css = Object.entries(THEMES).map(([key, t]) => themeCss(key, t)).join('\n') + `
/* While a custom theme is picked, native tiles lose the selected
   ring and bold label, the custom tile carries them. */
html[data-custom-theme] div[role="radiogroup"][aria-label="Colours"] button[role="radio"]:not([data-custom-tile]) > span:first-child,
html[data-custom-theme] div[role="radiogroup"][aria-label="Цвета"] button[role="radio"]:not([data-custom-tile]) > span:first-child {
  box-shadow: inset 0 0 0 1px rgb(var(--ink-rgb) / .12) !important;
}
html[data-custom-theme] div[role="radiogroup"][aria-label="Colours"] button[role="radio"]:not([data-custom-tile]) > span:last-child,
html[data-custom-theme] div[role="radiogroup"][aria-label="Цвета"] button[role="radio"]:not([data-custom-tile]) > span:last-child {
  font-weight: 400 !important;
  color: rgb(var(--ink-rgb) / .6) !important;
}
`;

  const KEY = 'grab-gruvbox-material';
  let current = 'gruvbox';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === '0' || saved === 'none') current = null;
    else if (saved && saved !== '1' && THEMES[saved]) current = saved;
  } catch (e) { /* storage unavailable, default Gruvbox */ }

  function setTheme(next) {
    current = next;
    if (current) document.documentElement.dataset.customTheme = current;
    else delete document.documentElement.dataset.customTheme;
    try { localStorage.setItem(KEY, current || 'none'); } catch (e) { /* ignore */ }
    syncTiles();
  }

  function applyStyle() {
    if (document.getElementById('grab-custom-themes')) return;
    const style = document.createElement('style');
    style.id = 'grab-custom-themes';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function coloursGroup() {
    return document.querySelector(
      'div[role="radiogroup"][aria-label="Colours"], div[role="radiogroup"][aria-label="Цвета"]'
    );
  }

  function syncTiles() {
    const group = coloursGroup();
    if (!group) return;
    group.querySelectorAll('[data-custom-tile]').forEach((tile) => {
      const picked = tile.dataset.customTile === current;
      tile.setAttribute('aria-checked', String(picked));
      const face = tile.firstElementChild;
      if (face) {
        face.style.setProperty('box-shadow', picked
          ? '0 0 0 2px var(--color-milk), 0 0 0 4px var(--color-ink)'
          : 'inset 0 0 0 1px rgb(var(--ink-rgb) / .12)', 'important');
      }
      const label = tile.lastElementChild;
      if (label) {
        label.style.setProperty('font-weight', picked ? '700' : '400', 'important');
        label.style.setProperty('color', picked ? 'var(--color-ink)' : 'rgb(var(--ink-rgb) / .6)', 'important');
      }
    });
  }

  function ensureTiles() {
    const group = coloursGroup();
    if (!group) return;
    const native = group.querySelectorAll('button[role="radio"]:not([data-custom-tile])');
    if (!native.length) return;
    for (const [key, t] of Object.entries(THEMES)) {
      if (group.querySelector(`[data-custom-tile="${key}"]`)) continue;
      // Clone a native tile so size, radius, font and label match exactly.
      const tile = native[native.length - 1].cloneNode(true);
      tile.dataset.customTile = key;
      tile.setAttribute('aria-label', t.name);
      tile.title = t.name;
      const face = tile.firstElementChild;
      if (face) {
        face.style.background = t.tileBg;
        const glyph = face.firstElementChild;
        if (glyph) {
          glyph.style.color = t.tileInk;
          const dot = glyph.lastElementChild;
          if (dot) dot.style.background = t.tileDot;
        }
      }
      const label = tile.lastElementChild;
      if (label) label.textContent = t.name;
      tile.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        setTheme(key);
      });
      group.appendChild(tile);
    }
    syncTiles();
  }

  // Picking any native colour turns the custom theme off, like a radio group.
  document.addEventListener('click', (event) => {
    if (!current) return;
    const btn = event.target.closest && event.target.closest('button[role="radio"]');
    if (!btn || btn.dataset.customTile) return;
    const group = coloursGroup();
    if (group && group.contains(btn)) setTheme(null);
  }, true);

  if (current) document.documentElement.dataset.customTheme = current;
  applyStyle();
  ensureTiles();

  // The app hydrates and re-renders after document-start and can drop
  // foreign nodes; put the style and the tiles back if that happens.
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      applyStyle();
      ensureTiles();
      if (current && document.documentElement.dataset.customTheme !== current) {
        document.documentElement.dataset.customTheme = current;
      }
      syncTiles();
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
