// ==UserScript==
// @name         DeepL dark theme
// @namespace    https://www.deepl.com/
// @version      1.0.0
// @description  Forces DeepL native dark theme: sets the dl_theme preference to dark, refreshes the dark mode gate, and keeps the dark class on html.
// @author       Muse
// @match        https://www.deepl.com/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  function apply() {
    try {
      // Native DeepL theme preference: JSON with a preference field.
      localStorage.setItem('dl_theme', JSON.stringify({ preference: 'dark' }));
      // Dark mode is gated: the gate value must be fresh, valid for 24 hours.
      localStorage.setItem('dl_dark_mode_gate', JSON.stringify({ savedAt: Date.now() }));
      // next-themes storage key used by the page shell.
      localStorage.setItem('theme', 'dark');
    } catch (e) {
      // Storage may be unavailable, the class below still applies.
    }
    var html = document.documentElement;
    if (!html.classList.contains('dark')) html.classList.add('dark');
    if (html.classList.contains('light')) html.classList.remove('light');
    if (html.getAttribute('data-theme') !== 'dark') html.setAttribute('data-theme', 'dark');
    if (html.style.colorScheme !== 'dark') html.style.colorScheme = 'dark';
  }

  apply();

  // React hydration can reset the html class to light, reapply when it does.
  new MutationObserver(apply).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'data-theme', 'style']
  });
  document.addEventListener('DOMContentLoaded', apply);
})();
