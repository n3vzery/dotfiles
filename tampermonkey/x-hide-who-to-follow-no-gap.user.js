// ==UserScript==
// @name         X Hide Who to follow, no gap
// @namespace    https://x.com/
// @version      1.0.0
// @description  Hides the Who to follow block in the X timeline and shifts the following posts up, so no empty gap is left in the virtualized list.
// @author       Muse
// @match        https://x.com/*
// @match        https://twitter.com/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  function isWhoToFollow(li) {
    if (li.querySelector('a[href^="/i/connect_people"]')) return true;
    var headings = li.querySelectorAll('h2');
    for (var i = 0; i < headings.length; i++) {
      var text = (headings[i].textContent || '').trim();
      if (text === 'Кого читать' || text === 'Who to follow') return true;
    }
    return false;
  }

  function getY(li) {
    var m = /translateY\((-?\d+(?:\.\d+)?)px\)/.exec(li.style.transform || '');
    return m ? parseFloat(m[1]) : null;
  }

  function setY(li, y) {
    li.style.transform = 'translateY(' + y + 'px)';
  }

  var scanning = false;

  function scan() {
    if (scanning) return;
    scanning = true;
    try {
      var uls = document.querySelectorAll('ul');
      uls.forEach(function (ul) {
        var lis = Array.prototype.slice.call(ul.querySelectorAll(':scope > li[data-index]'));
        if (!lis.length) return;
        var hidden = lis.filter(isWhoToFollow);
        if (!hidden.length) return;

        hidden.forEach(function (li) {
          li.style.display = 'none';
        });

        // Record the original Y React set, unless the current Y is the
        // shifted Y we set on a previous scan.
        lis.forEach(function (li) {
          var y = getY(li);
          if (y === null) return;
          var desired = li.dataset.xDesiredY ? parseFloat(li.dataset.xDesiredY) : null;
          if (desired === null || Math.abs(y - desired) > 0.5) {
            li.dataset.xOrigY = String(y);
          }
        });

        var sorted = lis.slice().sort(function (a, b) {
          return parseFloat(a.dataset.xOrigY || 0) - parseFloat(b.dataset.xOrigY || 0);
        });

        var cumulativeShift = 0;
        sorted.forEach(function (li, idx) {
          var origY = parseFloat(li.dataset.xOrigY || getY(li) || 0);
          if (isWhoToFollow(li)) {
            var next = sorted[idx + 1];
            var shift = next ? (parseFloat(next.dataset.xOrigY || origY) - origY) : 400;
            if (!(shift > 0 && shift < 2000)) shift = 400;
            var desiredHidden = origY - cumulativeShift;
            li.dataset.xDesiredY = String(desiredHidden);
            if (Math.abs((getY(li) || 0) - desiredHidden) > 0.5) setY(li, desiredHidden);
            cumulativeShift += shift;
          } else {
            var desired = origY - cumulativeShift;
            li.dataset.xDesiredY = String(desired);
            if (Math.abs((getY(li) || 0) - desired) > 0.5) setY(li, desired);
          }
        });

        if (cumulativeShift > 0 && ul.style.height) {
          var h = parseFloat(ul.style.height);
          var desiredH = ul.dataset.xDesiredH ? parseFloat(ul.dataset.xDesiredH) : null;
          if (desiredH === null || Math.abs(h - desiredH) > 0.5) {
            ul.dataset.xOrigH = String(h);
          }
          var newH = parseFloat(ul.dataset.xOrigH) - cumulativeShift;
          ul.dataset.xDesiredH = String(newH);
          if (Math.abs(h - newH) > 0.5) ul.style.height = newH + 'px';
        }
      });
    } catch (e) {
      // Do nothing rather than break the timeline on an unexpected shape.
    } finally {
      scanning = false;
    }
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      scan();
    });
  }

  function start() {
    scan();
    new MutationObserver(schedule).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'data-index']
    });
    // Virtualized lists reposition rows on scroll without always mutating
    // in a way the observer catches in time, so rescan periodically too.
    setInterval(scan, 500);
    window.addEventListener('scroll', schedule, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
