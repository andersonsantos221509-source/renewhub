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
  }

  function rectsOverlap(a, b, gap) {
    return !(a.right + gap < b.left || a.left - gap > b.right || a.bottom + gap < b.top || a.top - gap > b.bottom);
  }

  function avoidMapTools() {
    var btn = fab();
    if (!btn || !isMobile() || btn.classList.contains('rh-fab-away')) {
      if (btn) btn.style.bottom = '';
      return;
    }
    btn.style.bottom = '';
    var tools = document.getElementById('map-tools-fab');
    var sheet = document.getElementById('map-tools-sheet');
    var target = null;
    if (sheet && !sheet.hidden) target = sheet;
    else if (tools && tools.offsetParent !== null) target = tools;
    if (!target) return;
    var a = btn.getBoundingClientRect();
    var b = target.getBoundingClientRect();
    if (!rectsOverlap(a, b, 12) && a.bottom < b.top - 12) return;
    if (rectsOverlap(a, b, 12) || (a.right > b.left - 12 && a.bottom > b.top - 12 && a.top < b.bottom + 12)) {
      var lift = Math.max(16, window.innerHeight - b.top + 12);
      btn.style.bottom = 'calc(' + lift + 'px + env(safe-area-inset-bottom, 0px))';
    }
  }

  function onScroll() {
    if (!isMobile()) return;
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
  }

  window.addEventListener('scroll', requestScroll, { passive: true });
  window.addEventListener('resize', function () {
    avoidMapTools();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
