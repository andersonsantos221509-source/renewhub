/* RenewHub — UI móvel/tablet dos controles do mapa (≤1080px). Sem lógica de camadas. */
(function () {
  'use strict';

  var MQ = '(max-width: 1080px)';
  var TOOL_SELECTORS = [
    '.map-compare-control',
    '.map-area-control',
    '.map-distance-control',
    '.map-favs-control',
    '.map-ranking-control'
  ];
  var RIGHT_STACK_SELECTORS = [
    '.leaflet-control-zoom',
    '.map-custom-control'
  ];
  var RANKING_ICON = '<svg class="map-ranking-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19V9"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M22 19V8"/></svg>';

  var stage = null;
  var mapEl = null;
  var fab = null;
  var sheet = null;
  var backdrop = null;
  var chip = null;
  var chipLabel = null;
  var grid = null;
  var movedTools = [];
  var movedRight = [];
  var attribHome = null;
  var mobileOn = false;
  var sheetOpen = false;
  var lastFocus = null;
  var observer = null;

  function isMobile() {
    return Boolean(window.matchMedia && window.matchMedia(MQ).matches);
  }

  function qs(sel, root) {
    return (root || document).querySelector(sel);
  }

  function ensureUi() {
    if (!stage || fab) return;
    backdrop = document.createElement('div');
    backdrop.className = 'map-tools-backdrop';
    backdrop.hidden = true;
    backdrop.setAttribute('aria-hidden', 'true');

    sheet = document.createElement('div');
    sheet.className = 'map-tools-sheet';
    sheet.id = 'map-tools-sheet';
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'map-tools-sheet-title');
    sheet.innerHTML =
      '<div class="map-tools-sheet-head">' +
        '<h3 class="map-tools-sheet-title" id="map-tools-sheet-title">Ferramentas</h3>' +
        '<button type="button" class="map-tools-sheet-close" aria-label="Fechar ferramentas">✕</button>' +
      '</div>' +
      '<div class="map-tools-sheet-grid"></div>';
    grid = sheet.querySelector('.map-tools-sheet-grid');

    fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'map-tools-fab';
    fab.id = 'map-tools-fab';
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'map-tools-sheet');
    fab.setAttribute('aria-label', 'Ferramentas do mapa');
    fab.title = 'Ferramentas';
    fab.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg><span>Ferramentas</span>';

    chip = document.createElement('div');
    chip.className = 'map-tools-chip';
    chip.hidden = true;
    chip.setAttribute('role', 'status');
    chip.innerHTML = '<span class="map-tools-chip-label">Medindo…</span><button type="button" class="map-tools-chip-close" aria-label="Sair da ferramenta">✕</button>';
    chipLabel = chip.querySelector('.map-tools-chip-label');

    stage.appendChild(backdrop);
    stage.appendChild(sheet);
    stage.appendChild(fab);
    stage.appendChild(chip);

    var sheetObs = new MutationObserver(function () {
      syncChip();
    });
    sheetObs.observe(sheet, { attributes: true, subtree: true, attributeFilter: ['class'] });

    fab.addEventListener('click', function () {
      if (sheetOpen) closeToolsAndLayers(true);
      else openSheet();
    });
    sheet.querySelector('.map-tools-sheet-close').addEventListener('click', function () {
      var layers = document.getElementById('map-view-sheet');
      if (layers && !layers.hidden) {
        var layersClose = layers.querySelector('[data-map-layers-close]');
        if (layersClose) layersClose.click();
        return;
      }
      closeSheet(true);
    });
    backdrop.addEventListener('click', function (ev) {
      ev.preventDefault();
      closeToolsAndLayers(true);
    });
    chip.querySelector('.map-tools-chip-close').addEventListener('click', function () {
      exitActiveTool();
    });
    function onToolActivate(ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
      if (!btn || btn.classList.contains('map-tools-sheet-close')) return;
      if (btn.closest('.map-layers-sheet')) return;
      window.setTimeout(function () {
        closeSheet(false);
        syncChip();
        focusAfterTool();
      }, 0);
    }
    sheet.addEventListener('click', onToolActivate, true);
    document.addEventListener('click', function (ev) {
      if (!sheetOpen || !sheet) return;
      if (sheet.contains(ev.target) || (fab && fab.contains(ev.target))) return;
      if (ev.target.closest && (ev.target.closest('.map-view-toggle') || ev.target.closest('.map-view-panel'))) return;
      if (backdrop && (ev.target === backdrop || backdrop.contains(ev.target))) return;
      closeToolsAndLayers(true);
    });
  }

  function focusablesIn(root) {
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (el) {
      return !el.disabled && el.offsetParent !== null;
    });
  }

  function focusAfterTool() {
    if (chip && !chip.hidden) {
      var closeBtn = chip.querySelector('.map-tools-chip-close');
      if (closeBtn) closeBtn.focus();
      return;
    }
    if (fab) fab.focus();
  }

  function rememberMove(list, el, home) {
    if (!el || !home) return;
    list.push({ el: el, home: home, next: el.nextSibling });
  }

  function restoreMoves(list) {
    for (var i = list.length - 1; i >= 0; i--) {
      var item = list[i];
      if (!item.el || !item.home) continue;
      if (item.next && item.next.parentNode === item.home) item.home.insertBefore(item.el, item.next);
      else item.home.appendChild(item.el);
    }
    list.length = 0;
  }

  function ensureRankingIcon() {
    var btn = qs('#map-ranking-btn');
    if (!btn || btn.querySelector('svg')) return;
    btn.insertAdjacentHTML('afterbegin', RANKING_ICON);
  }

  function moveToolsIntoSheet() {
    var left = qs('.leaflet-top.leaflet-left', mapEl);
    if (!left || !grid) return;
    TOOL_SELECTORS.forEach(function (sel) {
      var el = qs(sel, mapEl) || qs(sel, grid);
      if (!el) return;
      if (el.parentNode !== grid) {
        rememberMove(movedTools, el, el.parentNode);
        grid.appendChild(el);
      }
    });
  }

  function stackRightControls() {
    var topRight = qs('.leaflet-top.leaflet-right', mapEl);
    if (!topRight) return;
    RIGHT_STACK_SELECTORS.forEach(function (sel) {
      var nodes;
      if (sel.charAt(0) === '#') {
        var btn = qs(sel, mapEl);
        nodes = btn ? [btn.closest('.leaflet-control') || btn.parentNode] : [];
      } else {
        nodes = Array.prototype.slice.call(mapEl.querySelectorAll(sel));
      }
      nodes.forEach(function (el) {
        if (!el || el.parentNode === topRight) return;
        if (el.querySelector && el.querySelector('#map-geolocate-ctrl')) {
          if (!el.classList.contains('map-geolocate-dup')) el.classList.add('map-geolocate-dup');
          return;
        }
        rememberMove(movedRight, el, el.parentNode);
        topRight.appendChild(el);
      });
    });
  }

  function moveAttributionBottomLeft() {
    var attrib = qs('.leaflet-control-attribution', mapEl);
    var bottomLeft = qs('.leaflet-bottom.leaflet-left', mapEl);
    if (!attrib || !bottomLeft) return;
    if (!attribHome) attribHome = { home: attrib.parentNode, next: attrib.nextSibling };
    if (attrib.parentNode !== bottomLeft) bottomLeft.appendChild(attrib);
  }

  function restoreAttribution() {
    var attrib = qs('.leaflet-control-attribution', mapEl);
    if (!attrib || !attribHome || !attribHome.home) return;
    if (attribHome.next && attribHome.next.parentNode === attribHome.home) {
      attribHome.home.insertBefore(attrib, attribHome.next);
    } else {
      attribHome.home.appendChild(attrib);
    }
    attribHome = null;
  }

  function activeTool() {
    var compare = qs('#map-compare-btn');
    var area = qs('#map-area-measure-btn');
    var dist = qs('#map-distance-measure-btn');
    if (compare && compare.classList.contains('is-active')) {
      return { btn: compare, label: 'Comparando…' };
    }
    if (area && area.classList.contains('is-active')) {
      return { btn: area, label: 'Medindo…' };
    }
    if (dist && dist.classList.contains('is-active')) {
      return { btn: dist, label: 'Medindo…' };
    }
    return null;
  }

  function syncChip() {
    if (!chip) return;
    var tool = mobileOn ? activeTool() : null;
    if (!tool) {
      chip.hidden = true;
      return;
    }
    chip.hidden = false;
    chipLabel.textContent = tool.label;
  }

  function exitActiveTool() {
    var tool = activeTool();
    if (tool && tool.btn) tool.btn.click();
    syncChip();
  }

  function openSheet() {
    if (!mobileOn || !sheet) return;
    lastFocus = document.activeElement;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheetOpen = true;
    fab.setAttribute('aria-expanded', 'true');
    var first = sheet.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (first) first.focus();
  }

  function closeSheet(restoreFocus) {
    if (!sheet) return;
    sheet.hidden = true;
    backdrop.hidden = true;
    sheetOpen = false;
    if (fab) fab.setAttribute('aria-expanded', 'false');
    if (restoreFocus && fab) fab.focus();
    else if (restoreFocus && lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  window.renewhubCloseMapTools = function () {
    closeSheet(false);
  };

  function closeToolsAndLayers(restoreFocus) {
    var layers = document.getElementById('map-view-sheet');
    var layersClose = layers && !layers.hidden ? layers.querySelector('[data-map-layers-close]') : null;
    if (layersClose) layersClose.click();
    if (sheet && !sheet.hidden) closeSheet(restoreFocus);
    else if (restoreFocus && fab) fab.focus();
  }

  function enableMobile() {
    if (!mapEl || !qs('#map-compare-btn')) return;
    ensureUi();
    ensureRankingIcon();
    stage.classList.add('map-mobile-ui');
    moveToolsIntoSheet();
    stackRightControls();
    moveAttributionBottomLeft();
    mobileOn = true;
    syncChip();
  }

  function disableMobile() {
    closeSheet(false);
    restoreMoves(movedTools);
    restoreMoves(movedRight);
    restoreAttribution();
    if (stage) stage.classList.remove('map-mobile-ui');
    if (chip) chip.hidden = true;
    mobileOn = false;
  }

  function syncMode() {
    if (!qs('#map-compare-btn')) return;
    if (isMobile()) enableMobile();
    else if (mobileOn) disableMobile();
  }

  function onKeydown(ev) {
    if (!sheetOpen || !sheet) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeSheet(true);
      return;
    }
    if (ev.key !== 'Tab') return;
    var items = focusablesIn(sheet);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    } else if (!sheet.contains(document.activeElement)) {
      ev.preventDefault();
      first.focus();
    }
  }

  function watchMap() {
    mapEl = document.getElementById('map');
    stage = document.querySelector('.map-stage');
    if (!mapEl || !stage) return;
    var obsScheduled = false;
    observer = new MutationObserver(function () {
      if (obsScheduled) return;
      obsScheduled = true;
      window.requestAnimationFrame(function () {
        obsScheduled = false;
        syncMode();
        if (mobileOn) {
          moveToolsIntoSheet();
          stackRightControls();
          syncChip();
        }
      });
    });
    observer.observe(mapEl, { childList: true, subtree: true });
    syncMode();
  }

  document.addEventListener('keydown', onKeydown);
  if (window.matchMedia) {
    var mql = window.matchMedia(MQ);
    if (typeof mql.addEventListener === 'function') mql.addEventListener('change', syncMode);
    else if (typeof mql.addListener === 'function') mql.addListener(syncMode);
  }
  window.addEventListener('resize', syncMode);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchMap);
  } else {
    watchMap();
  }
})();
