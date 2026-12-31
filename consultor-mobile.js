/* RenewHub — Consultor compacto no mobile; não mexe no drawer (PR #15). */
(function () {
  'use strict';

  var MQ = '(max-width: 1080px)';
  var lastY = 0;
  var ticking = false;
  var scrollShowTimer = 0;

  function isMobile() {
    return Boolean(window.matchMedia && window.matchMedia(MQ).matches);
  }

  function fab() {
    return document.getElementById('ai-fab');
  }

  function drawerOpen() {
    var drawer = document.getElementById('ai-drawer') ||
      document.querySelector('.rh-ai-drawer') ||
      document.getElementById('ai-assistant');
    if (!drawer) return false;
    if (drawer.hidden) return false;
    if (drawer.classList.contains('hidden') || drawer.classList.contains('is-hidden')) return false;
    if (drawer.getAttribute('aria-hidden') === 'true') return false;
    var btn = fab();
    if (btn && btn.getAttribute('aria-expanded') === 'true') return true;
    return drawer.classList.contains('rh-ai-drawer') && !drawer.classList.contains('hidden');
  }

  function labelFab(btn) {
    if (!btn) return;
    btn.setAttribute('aria-label', 'Abrir Consultor');
    if (!btn.getAttribute('title')) btn.setAttribute('title', 'Abrir Consultor');
  }

  function syncDrawer() {
    var btn = fab();
    var open = drawerOpen();
    document.body.classList.toggle('rh-ai-drawer-open', open);
    if (btn) btn.classList.toggle('rh-fab-away', open);
    if (btn && !open) btn.classList.remove('rh-fab-scroll-hide');
  }

  function rectsOverlap(a, b, gap) {
    return !(a.right + gap < b.left || a.left - gap > b.right || a.bottom + gap < b.top || a.top - gap > b.bottom);
  }

  function visibleRect(el) {
    if (!el || el.hidden) return null;
    var st = window.getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
    return r;
  }

  function obstacleRects() {
    var sels = [
      '.map-search-overlay .search-box',
      '.leaflet-control-zoom',
      '.leaflet-control-layers',
      '.map-view-toggle',
      '.map-view-panel',
      '.map-custom-control',
      '#map-tools-fab',
      '#map-tools-sheet',
      '.map-layers-sheet',
      '.map-tools-chip',
      '.map-legend',
      '.map-area-panel',
      '.map-distance-panel',
      '#map-compare-panel',
      '#map-favs-panel',
      '#map-ranking-panel',
      '#map-month-panel',
      '.leaflet-control-scale',
      '.leaflet-control-attribution',
      '.map-coords-badge'
    ];
    var out = [];
    sels.forEach(function (sel) {
      document.querySelectorAll(sel).forEach(function (el) {
        var r = visibleRect(el);
        if (r) out.push(r);
      });
    });
    return out;
  }

  function overlapsAny(rect, obstacles) {
    for (var i = 0; i < obstacles.length; i++) {
      if (rectsOverlap(rect, obstacles[i], 8)) return true;
    }
    return false;
  }

  function avoidMapTools() {
    var btn = fab();
    if (!btn || btn.classList.contains('rh-fab-away')) {
      if (btn) {
        btn.style.bottom = '';
        if (btn.classList.contains('rh-fab-blocked')) btn.classList.remove('rh-fab-blocked');
      }
      return;
    }
    btn.style.bottom = '';
    btn.style.top = '';
    btn.style.right = '';
    btn.classList.remove('rh-fab-blocked');
    var obstacles = obstacleRects();
    var rect = btn.getBoundingClientRect();
    if (!overlapsAny(rect, obstacles)) return;
    var lift = 16;
    obstacles.forEach(function (ob) {
      if (rectsOverlap(rect, ob, 8) || (rect.bottom > ob.top - 8 && rect.top < ob.bottom + 8 && rect.right > ob.left - 8 && rect.left < ob.right + 8)) {
        lift = Math.max(lift, window.innerHeight - ob.top + 12);
      }
    });
    if (lift < window.innerHeight - 72) {
      btn.style.bottom = 'calc(' + lift + 'px + env(safe-area-inset-bottom, 0px))';
      rect = btn.getBoundingClientRect();
      if (!overlapsAny(rect, obstacles)) return;
    }
    if (!isMobile()) {
      btn.style.right = 'calc(84px + env(safe-area-inset-right, 0px))';
      rect = btn.getBoundingClientRect();
      if (!overlapsAny(rect, obstacles)) return;
      btn.style.right = '';
    }
    btn.style.bottom = '';
    btn.classList.add('rh-fab-blocked');
  }

  function onScroll() {
    if (!isMobile()) {
      avoidMapTools();
      return;
    }
    var btn = fab();
    if (!btn || drawerOpen()) return;
    var y = window.scrollY || window.pageYOffset || 0;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      if (y > lastY + 8 && y > 80) btn.classList.add('rh-fab-scroll-hide');
      else if (y < lastY - 8) btn.classList.remove('rh-fab-scroll-hide');
      window.clearTimeout(scrollShowTimer);
      scrollShowTimer = window.setTimeout(function () {
        btn.classList.remove('rh-fab-scroll-hide');
        avoidMapTools();
      }, 420);
    } else {
      btn.classList.remove('rh-fab-scroll-hide');
    }
    lastY = y;
    avoidMapTools();
  }

  function requestScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      onScroll();
    });
  }

  function boot() {
    var btn = fab();
    if (btn) labelFab(btn);
    syncDrawer();
    avoidMapTools();
    var obs = new MutationObserver(function () {
      var live = fab();
      if (live) labelFab(live);
      syncDrawer();
      avoidMapTools();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', function () {
      window.setTimeout(function () {
        syncDrawer();
        avoidMapTools();
      }, 0);
    }, true);
    document.addEventListener('keydown', function () {
      window.setTimeout(function () {
        syncDrawer();
        avoidMapTools();
      }, 0);
    });
  }

  window.addEventListener('scroll', requestScroll, { passive: true });
  window.addEventListener('resize', function () {
    avoidMapTools();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
