// ==UserScript==
// @name         Instagram / Threads Media Context Menu
// @namespace    local.media-context-menu
// @version      2.7.1
// @description  Restore native right-click, selection and drag on Instagram and Threads photos and videos only.
// @match        *://www.instagram.com/*
// @match        *://www.threads.net/*
// @match        *://www.threads.com/*
// @grant        GM_download
// @connect      *
// @run-at       document-start
// ==/UserScript==

(() => {
  'use strict';

  // Browser items such as "Save video as..." and "Copy image" still
  // depend on the hit node: direct media URLs expose them, while
  // blob:/MediaSource (MSE/HLS) videos often do not. For blob videos
  // a minimal fallback menu appears inside the context-menu flow.


  // Captured media map, filled by document-start hooks below.
  // Entries are keyed by the identities found in GraphQL/JSON
  // responses so a blob:/MSE <video> can be matched to its real
  // CDN .mp4 without guessing from unrelated feed media.
  const capturedMedia = [];
  const capturedKeys = new Set();

  function rememberCapturedMedia(entry) {
    if (!entry.url || !/^https?:\/\//i.test(entry.url)) return;
    if (/\.(m3u8|mpd)(?:\?|$)/i.test(entry.url)) return;
    const key = [entry.mediaId, entry.shortcode, entry.url].join('|');
    if (capturedKeys.has(key)) return;
    capturedKeys.add(key);
    capturedMedia.push(entry);
    if (capturedMedia.length > 300) {
      const removed = capturedMedia.shift();
      capturedKeys.delete(
        [removed.mediaId, removed.shortcode, removed.url].join('|'));
    }
  }

  function cleanMediaUrl(value) {
    if (typeof value !== 'string') return '';
    const url = value
      .replace(/\\u0026/g, '&')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&');
    return /^https?:\/\//i.test(url) ? url : '';
  }

  function harvestMediaObject(node, context, depth, seen = new WeakSet()) {
    if (!node || typeof node !== 'object' || depth > 14) return;
    if (seen.has(node)) return;
    seen.add(node);
    const ctx = { ...context };
    if (node.pk || node.id || node.media_id || node.mediaId) {
      ctx.mediaId = String(node.pk || node.id ||
        node.media_id || node.mediaId);
    }
    if (node.code || node.shortcode) {
      ctx.shortcode = String(node.code || node.shortcode);
      ctx.code = ctx.shortcode;
    }
    if (node.pk) ctx.pk = String(node.pk);
    const owner = node.owner || node.user || node.author;
    if (owner && typeof owner === 'object' && owner.username) {
      ctx.owner = String(owner.username).toLowerCase();
    }
    if (typeof node.username === 'string' && node.pk) {
      ctx.owner = node.username.toLowerCase();
    }
    if (node.video_duration || node.duration) {
      ctx.duration = Number(node.video_duration || node.duration);
    }
    if (node.original_width || node.width) {
      ctx.width = Number(node.original_width || node.width);
    }
    if (node.original_height || node.height) {
      ctx.height = Number(node.original_height || node.height);
    }

    const versions = node.video_versions || node.videoVersions;
    if (Array.isArray(versions)) {
      const sorted = [...versions]
        .filter((version) => version && cleanMediaUrl(version.url))
        .sort((a, b) =>
          ((b.width || 0) * (b.height || 0)) -
          ((a.width || 0) * (a.height || 0)));
      for (const version of sorted.slice(0, 3)) {
        rememberCapturedMedia({
          ...ctx,
          url: cleanMediaUrl(version.url),
          width: Number(version.width || ctx.width || 0),
          height: Number(version.height || ctx.height || 0)
        });
      }
    }
    for (const field of ['video_url', 'playback_url', 'videoUrl']) {
      const url = cleanMediaUrl(node[field]);
      if (url && /\.mp4(?:\?|$)/i.test(url)) {
        rememberCapturedMedia({ ...ctx, url });
      }
    }
    // DASH manifests are segmented/encrypted MSE sources. A full
    // .mp4 BaseURL is usable; segment templates are not, and are
    // never saved as a broken file.
    if (typeof node.dash_manifest === 'string') {
      const manifest = node.dash_manifest
        .replace(/\\u0026/g, '&').replace(/\\\//g, '/');
      const baseUrls = manifest.match(
        /<BaseURL>(https?:\/\/[^<]+?\.mp4[^<]*)<\/BaseURL>/gi) || [];
      for (const match of baseUrls) {
        const url = cleanMediaUrl(
          match.replace(/<\/?BaseURL>/gi, '').trim());
        if (url) rememberCapturedMedia({ ...ctx, url });
      }
    }

    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') {
        harvestMediaObject(value, ctx, depth + 1, seen);
      }
    }
  }


  function harvestTextUrls(text) {
    // Relay/SSR chunks and embed HTML are not clean JSON. Extract
    // .mp4 URLs with the nearest preceding code/pk/username in the
    // same chunk so they stay indexed by identity, not global.
    const unescaped = text
      .replace(/\\u0026/g, '&')
      .replace(/\\\//g, '/')
      .replace(/&amp;/g, '&')
      .replace(/\\"/g, '"');
    const urlPattern = /https?:\/\/[^\s"'<>\\]+?\.mp4(?:\?[^\s"'<>\\]*)?/gi;
    let match;
    while ((match = urlPattern.exec(unescaped)) !== null) {
      const before = unescaped.slice(
        Math.max(0, match.index - 3000), match.index);
      const code = [...before.matchAll(
        /"(?:code|shortcode)"\s*:\s*"([A-Za-z0-9_-]+)"/g)].pop();
      const pk = [...before.matchAll(
        /"(?:pk|media_id|mediaId)"\s*:\s*"?(\d+)"?/g)].pop();
      const owner = [...before.matchAll(
        /"username"\s*:\s*"([A-Za-z0-9._]+)"/g)].pop();
      const width = [...before.matchAll(
        /"(?:original_width|width)"\s*:\s*(\d+)/g)].pop();
      const height = [...before.matchAll(
        /"(?:original_height|height)"\s*:\s*(\d+)/g)].pop();
      rememberCapturedMedia({
        url: cleanMediaUrl(match[0]),
        shortcode: code ? code[1] : '',
        code: code ? code[1] : '',
        mediaId: pk ? pk[1] : '',
        pk: pk ? pk[1] : '',
        owner: owner ? owner[1].toLowerCase() : '',
        width: width ? Number(width[1]) : 0,
        height: height ? Number(height[1]) : 0
      });
    }
  }

  function scanWindowPayloads() {
    // Post-hydration globals: __additionalDataLoaded data,
    // __initialData, relay/SSR stores. Only same-page objects with
    // media-shaped keys are harvested, with cycle protection.
    const names = Object.getOwnPropertyNames(window).filter((name) =>
      /additionalData|initialData|relay|ssr|__data/i.test(name));
    for (const name of names.slice(0, 40)) {
      try {
        const value = window[name];
        if (value && typeof value === 'object') {
          harvestMediaObject(value, {}, 0);
        }
      } catch { /* Some globals throw on access. */ }
    }
  }

  function harvestResponseText(text) {
    if (!text || text.length > 8000000) return;
    if (!/video_versions|video_url|playback_url|dash_manifest/.test(text)) {
      return;
    }
    try {
      harvestMediaObject(JSON.parse(text), {}, 0);
    } catch {
      // Relay/SSR chunk or embed HTML, not clean JSON.
      harvestTextUrls(text);
    }
  }

  function installCaptureHooks() {
    // document-start, Instagram/Threads origins only (the @match
    // rules already scope this script to those origins).
    const originalFetch = window.fetch;
    if (typeof originalFetch === 'function') {
      window.fetch = async function (...args) {
        const response = await originalFetch.apply(this, args);
        try {
          const type = response.headers.get('content-type') || '';
          if (/json|text/.test(type)) {
            response.clone().text()
              .then(harvestResponseText)
              .catch(() => {});
          }
        } catch { /* Capture must never break the page request. */ }
        return response;
      };
    }

    const xhrProto = XMLHttpRequest.prototype;
    const originalOpen = xhrProto.open;
    const originalSend = xhrProto.send;
    xhrProto.open = function (method, url, ...rest) {
      this.__mediaCaptureUrl = String(url || '');
      return originalOpen.call(this, method, url, ...rest);
    };
    xhrProto.send = function (...args) {
      this.addEventListener('load', () => {
        try {
          if (this.responseType === 'json' && this.response) {
            harvestMediaObject(this.response, {}, 0);
          } else if (!this.responseType || this.responseType === 'text') {
            harvestResponseText(this.responseText || '');
          }
        } catch { /* Capture must never break the page request. */ }
      });
      return originalSend.apply(this, args);
    };

    // Performance entries carry no media identity, so they are only
    // recorded as unidentified CDN hints and are never used alone
    // to pick a file for a video. Identity matching below decides.
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (/\.mp4(?:\?|$)/i.test(entry.name)) {
            rememberCapturedMedia({ url: entry.name, unidentified: true });
          }
        }
      });
      observer.observe({ type: 'resource', buffered: true });
    } catch { /* PerformanceObserver is optional. */ }
  }

  installCaptureHooks();

  const OLD_BUTTON_ID = 'ig-threads-media-download';
  const OLD_STYLE_ID = 'ig-threads-media-download-style';
  const MENU_ID = 'ig-threads-media-context-fallback';
  const CONTROL_SELECTOR = [
    'button',
    'a',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '[role="link"]',
    '[role="slider"]',
    '[aria-label="Close"]',
    '[aria-label="close"]',
    '[aria-label*="Close" i]'
  ].join(', ');

  let scanTimer = 0;
  let lastPointerScan = 0;
  let temporaryShields = [];
  let restoreTimer = 0;

  function cleanupDownloaderArtifacts() {
    document.getElementById(OLD_BUTTON_ID)?.remove();
    document.getElementById(OLD_STYLE_ID)?.remove();
    for (const el of document.querySelectorAll(
      '[data-media-hit-shield="neutralized"]')) {
      el.style.removeProperty('pointer-events');
      delete el.dataset.mediaHitShield;
    }
  }

  function isVisible(el) {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 &&
      style.display !== 'none' && style.visibility !== 'hidden' &&
      Number(style.opacity || 1) > 0;
  }

  function isControl(el) {
    return !(el instanceof Element) ||
      Boolean(el.closest(CONTROL_SELECTOR));
  }

  function containsControl(el) {
    return Boolean(el.querySelector?.(CONTROL_SELECTOR));
  }

  function isMediaTarget(target) {
    // Strictly the media element itself. Containers, dialog wrappers,
    // backdrops, headers, scrubbers, close buttons and other UI are
    // excluded.
    return target instanceof Element &&
      (target.tagName === 'IMG' || target.tagName === 'VIDEO') &&
      !isControl(target);
  }

  function isTransparent(el) {
    const bg = getComputedStyle(el).backgroundColor;
    return bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' ||
      /^rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(bg);
  }

  function shieldGeometryOk(el, media, maxAreaRatio = 1.3) {
    const rect = el.getBoundingClientRect();
    const mediaRect = media.getBoundingClientRect();
    const overlapWidth = Math.max(0,
      Math.min(rect.right, mediaRect.right) -
        Math.max(rect.left, mediaRect.left));
    const overlapHeight = Math.max(0,
      Math.min(rect.bottom, mediaRect.bottom) -
        Math.max(rect.top, mediaRect.top));
    const overlapArea = overlapWidth * overlapHeight;
    const mediaArea = mediaRect.width * mediaRect.height;
    const shieldArea = rect.width * rect.height;

    // The shield must match the media box closely. A modal wrapper,
    // backdrop or full-screen overlay is much larger and is skipped,
    // which keeps close/backdrop/header controls fully clickable.
    return overlapArea >= mediaArea * 0.9 &&
      shieldArea <= mediaArea * maxAreaRatio;
  }

  function isCloseTarget(target) {
    return target instanceof Element && Boolean(target.closest(
      '[aria-label="Close"], [aria-label="close"], ' +
      '[aria-label*="Close" i]'));
  }

  function playPauseLabel(el) {
    return /^(play|pause)\b/i.test(el.getAttribute?.('aria-label') || '');
  }

  function nestedControlsAreAudioOnly(el) {
    // Live Instagram reel structure observed 2026-12-28: group
    // "Video player" > button "Pause reel" containing button
    // "Audio is muted" and slider "Adjust volume". That overlay is
    // the blocker. Allow it only when every nested interactive
    // descendant is audio/volume, never Close or social actions.
    const interactive = el.querySelectorAll(
      'button, a, input, [role="button"], [role="link"], [role="slider"]');
    for (const child of interactive) {
      const label = child.getAttribute('aria-label') || '';
      if (!/mute|unmute|audio|volume|sound/i.test(label)) return false;
    }
    return true;
  }

  function isPlayPauseOverlay(el, video) {
    if (!(el instanceof Element) || el === video) return false;
    if (!el.matches('button, [role="button"]')) return false;
    if (!playPauseLabel(el)) return false;
    if (isCloseTarget(el)) return false;
    if (!nestedControlsAreAudioOnly(el)) return false;
    // Player box can be wider than the letterboxed video image.
    return shieldGeometryOk(el, video, 1.75);
  }

  function isLeafHitShield(el, media) {
    if (!(el instanceof Element) || el === media) return false;
    if (isControl(el) || containsControl(el)) return false;
    if (el.matches('[role="dialog"], [aria-modal="true"], dialog, article, main, header, nav')) {
      return false;
    }
    if (el.children.length > 0) return false;
    if ((el.textContent || '').trim()) return false;
    if (!isTransparent(el)) return false;
    const style = getComputedStyle(el);
    if (style.position !== 'absolute' && style.position !== 'fixed') {
      return false;
    }
    return shieldGeometryOk(el, media);
  }

  function isVideoShield(el, video) {
    // Exact live blocker: the full-player "Pause reel" button. It is
    // a control and contains audio controls, so the generic shield
    // rules excluded it and right-click never reached the <video>.
    // Bypass it only temporarily, only in the right-button flow.
    if (isPlayPauseOverlay(el, video)) return true;

    // Other video wrappers/shields may contain a play glyph, but
    // never a real control: no buttons, links, sliders, close icons
    // with a Close label, text, dialog wrappers or backdrops.
    if (!(el instanceof Element) || el === video) return false;
    if (isControl(el) || containsControl(el)) return false;
    if (el.matches('[role="dialog"], [aria-modal="true"], dialog, article, main, header, nav')) {
      return false;
    }
    if ((el.textContent || '').trim()) return false;
    if (!isTransparent(el)) return false;
    const style = getComputedStyle(el);
    if (style.position !== 'absolute' && style.position !== 'fixed' &&
        style.position !== 'relative') {
      return false;
    }
    return shieldGeometryOk(el, video);
  }

  function prepareMedia(media) {
    media.style.setProperty('pointer-events', 'auto', 'important');
    media.style.setProperty('-webkit-user-select', 'auto', 'important');
    media.style.setProperty('user-select', 'auto', 'important');
    if (media.tagName === 'IMG') media.draggable = true;
    media.removeAttribute('oncontextmenu');
    media.removeAttribute('onselectstart');
    media.removeAttribute('ondragstart');
  }

  function mediaUnderPoint(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const stack = document.elementsFromPoint(x, y);
    const mediaIndex = stack.findIndex((el) => isMediaTarget(el));
    if (mediaIndex < 0) return null;
    const media = stack[mediaIndex];
    const rect = media.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100) return null;
    return { stack, mediaIndex, media };
  }

  function neutralizeImageStackAt(x, y) {
    const hit = mediaUnderPoint(x, y);
    if (!hit || hit.media.tagName !== 'IMG') return;
    prepareMedia(hit.media);
    for (const el of hit.stack.slice(0, hit.mediaIndex)) {
      if (!isLeafHitShield(el, hit.media)) continue;
      el.dataset.mediaHitShield = 'neutralized';
      el.style.setProperty('pointer-events', 'none', 'important');
    }
  }

  function restoreTemporaryShields() {
    clearTimeout(restoreTimer);
    restoreTimer = 0;
    for (const entry of temporaryShields) {
      if (entry.value) {
        entry.el.style.setProperty(
          'pointer-events', entry.value, entry.priority);
      } else {
        entry.el.style.removeProperty('pointer-events');
      }
      delete entry.el.dataset.mediaHitShieldTemporary;
    }
    temporaryShields = [];
  }

  function bypassVideoShieldAt(x, y) {
    // Right-button flow only: temporarily disable the exact shield
    // layers above this video so the following contextmenu event is
    // targeted at the <video> itself. Left-click play/pause, the
    // scrubber and the modal X are never touched, and the shield is
    // restored shortly after the menu opens.
    const hit = mediaUnderPoint(x, y);
    if (!hit || hit.media.tagName !== 'VIDEO') return null;
    prepareMedia(hit.media);

    restoreTemporaryShields();
    for (const el of hit.stack.slice(0, hit.mediaIndex)) {
      if (!isVideoShield(el, hit.media)) continue;
      temporaryShields.push({
        el,
        value: el.style.getPropertyValue('pointer-events'),
        priority: el.style.getPropertyPriority('pointer-events')
      });
      el.dataset.mediaHitShieldTemporary = '1';
      el.style.setProperty('pointer-events', 'none', 'important');
    }
    if (temporaryShields.length) {
      restoreTimer = setTimeout(restoreTemporaryShields, 1200);
    }
    return hit.media;
  }

  function scanVisibleMedia() {
    const media = [...document.querySelectorAll(
      'article img, article video, [role="dialog"] img, ' +
      '[role="dialog"] video, main img, main video')]
      .filter((el) => {
        if (!isMediaTarget(el) || !isVisible(el)) return false;
        const rect = el.getBoundingClientRect();
        return rect.width >= 100 && rect.height >= 100;
      })
      .slice(0, 24);

    for (const el of media) {
      prepareMedia(el);
      if (el.tagName !== 'IMG') continue;
      const rect = el.getBoundingClientRect();
      neutralizeImageStackAt(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2);
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      scanInlinePayloads();
      scanWindowPayloads();
      scanVisibleMedia();
    }, 180);
  }

  function resolvedVideoUrl(video) {
    // Strictly bound to the exact <video> that triggered the menu.
    // No performance-resource, JSON-payload, feed or page-global
    // fallback: those can resolve to unrelated media and save the
    // wrong file.
    const candidates = [
      video.currentSrc,
      video.src,
      ...[...video.querySelectorAll('source')].map((source) => source.src),
      video.dataset.videoUrl,
      video.dataset.src,
      video.getAttribute('data-video-url')
    ];
    for (const candidate of candidates) {
      if (candidate && /^https?:\/\//i.test(candidate)) return candidate;
    }
    return '';
  }


  function videoIdentity(video) {
    const identity = {
      mediaId: '',
      shortcode: '',
      owner: '',
      width: video.videoWidth || 0,
      height: video.videoHeight || 0,
      duration: Number.isFinite(video.duration) ? video.duration : 0
    };
    const container = video.closest(
      'article, [role="dialog"], main') || document;
    const links = container.querySelectorAll ?
      container.querySelectorAll('a[href]') : [];
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const post = href.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
      if (post && !identity.shortcode) identity.shortcode = post[1];
      const profile = href.match(/^\/([A-Za-z0-9._]+)\/?(?:\?|$)/);
      if (profile && !identity.owner &&
          !/^(p|reel|reels|tv|explore|direct|accounts)$/.test(profile[1])) {
        identity.owner = profile[1].toLowerCase();
      }
    }
    const pagePost = location.pathname.match(
      /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
    if (pagePost) identity.shortcode = pagePost[1];
    // Media ID from the element/container dataset or nearby links,
    // for direct post/reel pages where hooks missed the response.
    const idSources = [
      video.dataset.mediaId, video.dataset.media_id,
      video.getAttribute('data-media-id'),
      container.dataset?.mediaId, container.dataset?.media_id
    ];
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const idMatch = href.match(/[?&](?:media_id|mediaId)=(\d+)/);
      if (idMatch) idSources.push(idMatch[1]);
    }
    const pageId = location.search.match(/[?&](?:media_id|mediaId)=(\d+)/);
    if (pageId) idSources.push(pageId[1]);
    identity.mediaId = String(idSources.find(Boolean) || '');
    return identity;
  }


  const scannedInlineScripts = new WeakMap();

  function scanInlinePayloads() {
    // Direct /p/<shortcode>/ and /reel/<shortcode>/ loads often put
    // the media JSON in inline hydration scripts before any fetch
    // or XHR hook can see it. Harvest those payloads on demand.
    let budget = 12000000;
    const scripts = document.querySelectorAll(
      'script[type="application/json"], ' +
      'script[type="application/ld+json"], script:not([src])');
    for (const script of scripts) {
      const text = script.textContent || '';
      if (!text || text.length > 8000000) continue;
      if (!/video_versions|video_url|playback_url|dash_manifest/.test(text)) {
        continue;
      }
      if (scannedInlineScripts.get(script) === text.length) continue;
      scannedInlineScripts.set(script, text.length);
      budget -= text.length;
      if (budget < 0) break;
      harvestResponseText(text);
    }
  }

  function performanceMp4Url(video, identity) {
    // Performance resources have no identity fields, so a CDN .mp4
    // is used only when the URL itself carries the shortcode, media
    // ID or owner, or when this is a direct post/reel page with a
    // single visible large video and a single distinct .mp4
    // resource. Anything ambiguous resolves to no URL.
    let entries = [];
    try {
      entries = performance.getEntriesByType('resource')
        .filter((entry) => /\.mp4(?:\?|$)/i.test(entry.name));
    } catch { return ''; }
    const urls = [...new Set(entries.map((entry) => entry.name))];
    if (!urls.length) return '';

    const needles = [identity.shortcode, identity.mediaId, identity.owner]
      .filter(Boolean).map((value) => value.toLowerCase());
    const labelled = urls.filter((url) =>
      needles.some((needle) => url.toLowerCase().includes(needle)));
    if (labelled.length === 1) return labelled[0];
    if (labelled.length > 1) return '';

    const directPage = /\/(?:p|reel|reels|tv)\/[A-Za-z0-9_-]+/.test(
      location.pathname);
    if (!directPage || urls.length !== 1) return '';
    const largeVideos = [...document.querySelectorAll('video')]
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width >= 100 && rect.height >= 100 && isVisible(el);
      });
    return largeVideos.length === 1 && largeVideos[0] === video ?
      urls[0] : '';
  }

  function matchedCapturedUrl(video) {
    const identity = videoIdentity(video);
    scanInlinePayloads();
    const identified = capturedMedia.filter((entry) => !entry.unidentified);

    // Exact media ID, when the page or DOM exposes one.
    if (identity.mediaId) {
      const byId = identified.filter(
        (entry) => entry.mediaId === identity.mediaId);
      if (byId.length) return byId[0].url;
    }

    // Strongest: exact shortcode from the post/reel link or URL.
    if (identity.shortcode) {
      const exact = identified.filter(
        (entry) => entry.shortcode === identity.shortcode);
      if (exact.length) return exact[0].url;
    }

    // Next: owner plus exact encoded dimensions.
    if (identity.owner && identity.width && identity.height) {
      const owned = identified.filter((entry) =>
        entry.owner === identity.owner &&
        entry.width === identity.width &&
        entry.height === identity.height);
      const urls = [...new Set(owned.map((entry) => entry.url))];
      if (urls.length === 1) return urls[0];
    }

    // Last: dimensions plus duration, only when it is unambiguous.
    if (identity.width && identity.height && identity.duration) {
      const timed = identified.filter((entry) =>
        entry.width === identity.width &&
        entry.height === identity.height &&
        entry.duration &&
        Math.abs(entry.duration - identity.duration) < 0.75);
      const urls = [...new Set(timed.map((entry) => entry.url))];
      if (urls.length === 1) return urls[0];
    }

    // Direct post/reel page fallback: performance resources,
    // filtered by shortcode/media ID/owner or single-video context.
    return performanceMp4Url(video, identity);
  }

  function resolveMenuVideoUrl(video) {
    // Order: direct non-blob src/currentSrc on this exact element,
    // then identity-matched CDN URL from captured responses, then
    // no URL. Unidentified performance hints never decide alone.
    const direct = resolvedVideoUrl(video);
    if (direct) return direct;
    return matchedCapturedUrl(video);
  }


  const lookupAttempted = new Set();

  async function lookupDirectPostUrl(video) {
    // Same-origin metadata fallback, direct /p/ or /reel/ views
    // only, and only when nothing was captured yet for this
    // shortcode. Embed HTML and the legacy JSON view are parsed
    // with the same identity-indexed harvesters; validation before
    // saving is unchanged.
    const identity = videoIdentity(video);
    const shortcode = identity.shortcode;
    if (!shortcode) return '';
    if (!/\/(?:p|reel|reels|tv)\/[A-Za-z0-9_-]+/.test(location.pathname)) {
      return '';
    }
    if (lookupAttempted.has(shortcode)) return matchedCapturedUrl(video);
    lookupAttempted.add(shortcode);

    const kind = /\/reel/.test(location.pathname) ? 'reel' : 'p';
    // Shortcode decodes deterministically to the numeric media ID,
    // which unlocks the same-origin media info API even when the
    // embed page returns a broken-link shell.
    const alphabet =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let mediaId = identity.mediaId || '';
    if (!mediaId) {
      let value = 0n;
      for (const char of shortcode) {
        const digit = alphabet.indexOf(char);
        if (digit < 0) { value = 0n; break; }
        value = value * 64n + BigInt(digit);
      }
      if (value > 0n) mediaId = value.toString();
    }
    const endpoints = [
      ...(mediaId ? [{
        url: `${location.origin}/api/v1/media/${mediaId}/info/`,
        headers: {
          'X-IG-App-ID': '936619743392459',
          'X-Requested-With': 'XMLHttpRequest'
        }
      }] : []),
      {
        url: `${location.origin}/${kind}/${shortcode}/embed/`,
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      },
      {
        url: `${location.origin}/${kind}/${shortcode}/?__a=1&__d=dis`,
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      }
    ];
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint.url, {
          credentials: 'include',
          headers: endpoint.headers
        });
        if (!response.ok) continue;
        const text = await response.text();
        harvestResponseText(text);
        harvestTextUrls(text);
        // The embed/API endpoint itself is addressed by this exact
        // shortcode, so every .mp4 in its response belongs to this
        // post even when the chunk carries no nearby code/pk/owner
        // for the identity matcher. Tag them explicitly; without
        // this the matcher rejected the harvested URL and the menu
        // fell back to "No direct video URL exposed (blob/MSE)".
        const unescaped = text
          .replace(/\\u0026/g, '&')
          .replace(/\\\//g, '/')
          .replace(/&amp;/g, '&')
          .replace(/\\"/g, '"');
        const mp4Urls = [...new Set(
          [...unescaped.matchAll(
            /https?:\/\/[^\s"'<>\\]+?\.mp4(?:\?[^\s"'<>\\]*)?/gi)]
            .map((match) => cleanMediaUrl(match[0]))
            .filter(Boolean))];
        for (const mp4Url of mp4Urls) {
          rememberCapturedMedia({
            url: mp4Url,
            shortcode,
            code: shortcode,
            mediaId: identity.mediaId || '',
            pk: identity.mediaId || '',
            owner: identity.owner || '',
            width: identity.width || 0,
            height: identity.height || 0,
            duration: identity.duration || 0
          });
        }
        const matched = matchedCapturedUrl(video);
        if (matched) return matched;
      } catch { /* Try the next same-origin endpoint. */ }
    }
    return matchedCapturedUrl(video);
  }

  async function resolveOrLookup(video, x, y) {
    const resolved = resolveMenuVideoUrl(video);
    if (resolved) {
      showBlobVideoFallback(video, x, y);
      return;
    }
    showStatusNotice('Resolving video URL...');
    const lookedUp = await lookupDirectPostUrl(video);
    if (lookedUp) {
      showBlobVideoFallback(video, x, y);
    } else {
      showStatusNotice('No direct video URL exposed (blob/MSE)');
    }
  }

  function showStatusNotice(text) {
    document.getElementById('ig-threads-media-status')?.remove();
    const notice = document.createElement('div');
    notice.id = 'ig-threads-media-status';
    notice.setAttribute('role', 'status');
    notice.textContent = text;
    notice.style.cssText = [
      'position:fixed', 'left:50%', 'bottom:24px',
      'transform:translateX(-50%)', 'z-index:2147483647',
      'padding:8px 12px', 'border-radius:10px',
      'background:rgba(24,24,24,.94)', 'color:#fff',
      'font:13px/1.35 system-ui,sans-serif',
      'box-shadow:0 10px 32px rgba(0,0,0,.38)',
      'pointer-events:none'
    ].join(';');
    document.body?.appendChild(notice);
    setTimeout(() => notice.remove(), 3200);
  }

  function closeFallbackMenu() {
    document.getElementById(MENU_ID)?.remove();
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch { /* Fall through to the textarea path. */ }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  }

  function showBlobVideoFallback(video, x, y) {
    closeFallbackMenu();
    const url = resolveMenuVideoUrl(video);
    const menu = document.createElement('div');
    menu.id = MENU_ID;
    menu.setAttribute('role', 'menu');
    menu.style.cssText = [
      'position:fixed', 'z-index:2147483647', 'min-width:220px',
      'padding:6px', 'border:1px solid rgba(255,255,255,.22)',
      'border-radius:10px', 'background:rgba(24,24,24,.96)',
      'color:#fff', 'font:13px/1.35 system-ui,sans-serif',
      'box-shadow:0 10px 32px rgba(0,0,0,.38)'
    ].join(';');
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - 238))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - 290))}px`;

    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.style.cssText = [
      'display:none', 'padding:7px 9px 3px',
      'color:rgba(255,255,255,.72)', 'font:12px/1.35 system-ui,sans-serif'
    ].join(';');
    const setStatus = (text) => {
      status.textContent = text;
      status.style.display = text ? 'block' : 'none';
    };

    const addItem = (label, action, disabled, keepOpen) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.textContent = label;
      item.disabled = Boolean(disabled);
      item.style.cssText = [
        'display:block', 'width:100%', 'padding:7px 9px',
        'border:0', 'border-radius:7px', 'background:transparent',
        'color:inherit', 'font:inherit', 'text-align:left',
        disabled ? 'opacity:.45;cursor:default' : 'cursor:pointer'
      ].join(';');
      if (!disabled) {
        item.addEventListener('mouseenter', () => {
          item.style.background = 'rgba(255,255,255,.12)';
        });
        item.addEventListener('mouseleave', () => {
          item.style.background = 'transparent';
        });
        item.addEventListener('click', () => {
          if (!keepOpen) closeFallbackMenu();
          action();
        });
      }
      menu.appendChild(item);
    };

    const fallbackOpenAndCopy = (reason) => {
      if (!url) {
        setStatus('No direct video URL exposed (blob/MSE).');
        return;
      }
      void copyText(url);
      window.open(url, '_blank', 'noopener,noreferrer');
      setStatus(`${reason} Opened the resolved URL and copied it.`);
    };

    const detectContainer = (bytes, contentType) => {
      const ascii = (start, length) => String.fromCharCode(
        ...bytes.slice(start, start + length));
      // ISO-BMFF: size + "ftyp" + major brand.
      if (bytes.length >= 12 && ascii(4, 4) === 'ftyp') {
        return ascii(8, 4).startsWith('qt') ? 'mov' : 'mp4';
      }
      // EBML: WebM / Matroska.
      if (bytes[0] === 0x1a && bytes[1] === 0x45 &&
          bytes[2] === 0xdf && bytes[3] === 0xa3) {
        return /matroska/i.test(contentType) ? 'mkv' : 'webm';
      }
      // RIFF AVI.
      if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'AVI ') return 'avi';
      // MPEG transport stream sync byte, repeated every 188 bytes.
      if (bytes[0] === 0x47 && bytes[188] === 0x47 &&
          bytes[376] === 0x47) return 'ts';
      return '';
    };

    const saveValidatedBlob = (blob, filename) => {
      const objectUrl = URL.createObjectURL(blob);
      const anchorSave = () => {
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
        setStatus('Download finished.');
      };
      if (typeof GM_download !== 'function') {
        anchorSave();
        return;
      }
      try {
        GM_download({
          url: objectUrl,
          name: filename,
          saveAs: false,
          onload: () => {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
            setStatus('Download finished.');
          },
          onerror: anchorSave,
          ontimeout: anchorSave
        });
      } catch {
        anchorSave();
      }
    };

    const downloadVideo = async () => {
      // Menu-only download: no floating DL button, no queue. The URL
      // comes only from this exact <video> element. A blob:/MSE/HLS
      // source is never written to disk as a broken file.
      if (!url || url.startsWith('blob:')) {
        setStatus('No direct video URL on this video element (blob/MSE).');
        return;
      }
      if (/\.(m3u8|mpd)(?:\?|$)/i.test(url)) {
        void copyText(url);
        setStatus('HLS/DASH playlist only, not a media file. URL copied.');
        return;
      }

      setStatus('Verifying video file...');
      let response;
      try {
        response = await fetch(url, {
          credentials: 'include',
          redirect: 'follow',
          cache: 'no-store'
        });
      } catch {
        fallbackOpenAndCopy('Could not verify the video file.');
        return;
      }
      if (!response.ok) {
        fallbackOpenAndCopy(`Video request failed (${response.status}).`);
        return;
      }

      const contentType = (response.headers.get('content-type') || '')
        .toLowerCase();
      if (/text\/html|application\/json|mpegurl|dash\+xml|text\/plain/.test(
          contentType)) {
        void copyText(url);
        setStatus(`Not a media file (${contentType || 'unknown type'}). ` +
          'Nothing saved, URL copied.');
        return;
      }

      let blob;
      try {
        blob = await response.blob();
      } catch {
        fallbackOpenAndCopy('Video download was interrupted.');
        return;
      }

      const declaredLength = Number(
        response.headers.get('content-length') || 0);
      const encoding = response.headers.get('content-encoding') || '';
      if (declaredLength > 0 && !encoding &&
          blob.size !== declaredLength) {
        void copyText(url);
        setStatus('Partial file received. Nothing saved, URL copied.');
        return;
      }
      if (blob.size < 1024) {
        void copyText(url);
        setStatus('File is too small to be a video. Nothing saved.');
        return;
      }

      const head = new Uint8Array(await blob.slice(0, 564).arrayBuffer());
      const extension = detectContainer(head, contentType);
      if (!extension) {
        void copyText(url);
        setStatus('Response is not a recognized video container. ' +
          'Nothing saved, URL copied.');
        return;
      }
      if (contentType && !contentType.startsWith('video/') &&
          contentType !== 'application/octet-stream' &&
          contentType !== 'binary/octet-stream') {
        void copyText(url);
        setStatus(`Unexpected content type (${contentType}). ` +
          'Nothing saved, URL copied.');
        return;
      }

      const site = location.hostname.includes('threads') ?
        'threads' : 'instagram';
      const stamp = new Date().toISOString()
        .replace(/[-:]/g, '').replace(/\..+$/, '').replace('T', '-');
      setStatus('Downloading video...');
      saveValidatedBlob(blob, `${site}-video-${stamp}.${extension}`);
    };

    addItem(video.paused ? 'Play' : 'Pause', () => {
      if (video.paused) void video.play();
      else video.pause();
    });
    addItem(video.muted ? 'Unmute' : 'Mute', () => {
      video.muted = !video.muted;
    });
    addItem('Fullscreen', () => {
      void video.requestFullscreen?.();
    });
    addItem('Download video', downloadVideo, false, true);
    addItem(url ? 'Copy resolved video URL' :
      'No direct video URL exposed (blob/MSE)',
      () => void copyText(url), !url);
    addItem('Open resolved video URL', () => {
      window.open(url, '_blank', 'noopener,noreferrer');
    }, !url);
    menu.appendChild(status);

    document.body.appendChild(menu);
  }

  function isBlobVideo(video) {
    const src = video.currentSrc || video.src || '';
    return src.startsWith('blob:') || Boolean(video.srcObject);
  }

  // Right-button unblocking on the media target itself, plus the
  // temporary video-shield bypass. Left and middle buttons return
  // immediately, so play/pause, scrubbing, backdrop and X close
  // behave exactly as the page intends.
  for (const type of ['pointerdown', 'mousedown']) {
    window.addEventListener(type, (event) => {
      if (event.button !== 2) return;
      if (isMediaTarget(event.target)) {
        event.stopPropagation();
        return;
      }
      // Modal X and every Close control stay completely untouched.
      if (isCloseTarget(event.target)) return;
      const control = event.target instanceof Element
        ? event.target.closest(CONTROL_SELECTOR) : null;
      if (control && !playPauseLabel(control)) return;
      // The target is usually the "Pause reel" overlay button, so
      // do not return on isControl() before hit-testing. The bypass
      // itself rejects Close, mute, volume, scrubber and social
      // controls unless they are nested audio-only controls inside
      // a full-player Play/Pause overlay.
      if (bypassVideoShieldAt(event.clientX, event.clientY)) {
        event.stopPropagation();
      }
    }, true);
  }

  for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
    window.addEventListener(type, (event) => {
      if (type === 'contextmenu' && !isMediaTarget(event.target) &&
          !isCloseTarget(event.target) &&
          !(event.target instanceof Element &&
            event.target.closest(CONTROL_SELECTOR) &&
            !playPauseLabel(event.target.closest(CONTROL_SELECTOR)))) {
        // Long-press / keyboard menu over a shield: the native menu
        // target cannot be changed retroactively, so bypass the
        // shield for the next attempt and use the fallback menu for
        // the underlying video in this attempt.
        const video = bypassVideoShieldAt(event.clientX, event.clientY);
        if (video) {
          event.preventDefault();
          event.stopPropagation();
          // Custom overlay menu only when a valid URL resolved;
          // otherwise a brief status notice and no broken download.
          void resolveOrLookup(video, event.clientX, event.clientY);
          return;
        }
      }

      if (!isMediaTarget(event.target)) return;

      if (type === 'contextmenu' &&
          event.target.tagName === 'VIDEO' &&
          isBlobVideo(event.target)) {
        // Native menu would hide "Save video as..." for blob/MSE.
        // Resolve from captured payloads first, then the same-origin
        // direct-post lookup; custom menu only with a valid URL,
        // otherwise the status notice and no broken download.
        event.preventDefault();
        event.stopPropagation();
        void resolveOrLookup(
          event.target, event.clientX, event.clientY);
        return;
      }

      // Stop site blockers, never preventDefault(): the native
      // context menu, selection or drag must still happen.
      event.stopPropagation();
    }, true);
  }

  // Fallback-menu dismissal only; nothing is stopped or prevented.
  window.addEventListener('pointerdown', (event) => {
    const menu = document.getElementById(MENU_ID);
    if (menu && !menu.contains(event.target)) closeFallbackMenu();
  }, true);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeFallbackMenu();
  }, true);
  addEventListener('scroll', closeFallbackMenu,
    { capture: true, passive: true });
  addEventListener('resize', closeFallbackMenu, { passive: true });

  // Image shields are neutralized ahead of right-click because the
  // browser picks the hit target before contextmenu fires. This
  // listener is passive and never stops or prevents anything.
  window.addEventListener('pointermove', (event) => {
    const now = Date.now();
    if (now - lastPointerScan < 160) return;
    lastPointerScan = now;
    neutralizeImageStackAt(event.clientX, event.clientY);
  }, { capture: true, passive: true });

  addEventListener('scroll', scheduleScan,
    { capture: true, passive: true });
  addEventListener('resize', scheduleScan, { passive: true });
  addEventListener('popstate', scheduleScan);


  let extractionTimers = [];

  function rerunExtraction() {
    // Direct post/reel navigation and profile-modal opening are
    // SPA transitions: payloads and DOM arrive after the URL
    // change, so extract now and again as hydration settles.
    scanInlinePayloads();
    scanWindowPayloads();
    scheduleScan();
    for (const timer of extractionTimers) clearTimeout(timer);
    extractionTimers = [300, 1000, 2500].map((delay) =>
      setTimeout(() => {
        scanInlinePayloads();
        scanWindowPayloads();
        scheduleScan();
      }, delay));
  }

  function installNavigationHooks() {
    for (const method of ['pushState', 'replaceState']) {
      const original = history[method];
      history[method] = function (...args) {
        const result = original.apply(this, args);
        rerunExtraction();
        return result;
      };
    }
    addEventListener('popstate', rerunExtraction);
  }

  cleanupDownloaderArtifacts();
  if (document.readyState === 'loading') {
    addEventListener('DOMContentLoaded', scanInlinePayloads,
      { once: true });
  } else {
    scanInlinePayloads();
  }
  installNavigationHooks();
  scheduleScan();
  setInterval(scanVisibleMedia, 2000);
  new MutationObserver(scheduleScan)
    .observe(document.documentElement, { childList: true, subtree: true });
})();
