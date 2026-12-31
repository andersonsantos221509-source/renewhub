// RenewHub — Registro compartilhado de Service Worker e banner de atualização PWA
(function () {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', function () {
    var refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    function showSwUpdateBanner(waitingWorker) {
      if (!waitingWorker || typeof document === 'undefined' || document.getElementById('rh-sw-update-banner')) return;
      var bar = document.createElement('div');
      bar.id = 'rh-sw-update-banner';
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      bar.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:10060;background:#101722;color:#e6f1ff;border:1px solid rgba(56,189,248,0.45);border-radius:12px;padding:10px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 12px 32px rgba(0,0,0,0.5);font-size:0.88rem;max-width:calc(100vw - 24px);';
      bar.innerHTML = '<span>Nova versão disponível</span><button type="button" id="rh-sw-update-now" style="border:none;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer;background:linear-gradient(135deg,#0ea5e9,#10b981);color:#061019;">Atualizar</button><button type="button" id="rh-sw-update-dismiss" aria-label="Fechar aviso de atualização" style="border:1px solid rgba(148,163,184,0.35);border-radius:8px;padding:6px 10px;cursor:pointer;background:transparent;color:#cbd5e1;">Depois</button>';
      document.body.appendChild(bar);

      var btnNow = document.getElementById('rh-sw-update-now');
      var btnDismiss = document.getElementById('rh-sw-update-dismiss');
      if (btnNow) {
        btnNow.addEventListener('click', function () {
          btnNow.disabled = true;
          btnNow.textContent = 'Atualizando...';
          try {
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          } catch (_) {
            window.location.reload();
          }
        });
      }
      if (btnDismiss) {
        btnDismiss.addEventListener('click', function () {
          if (bar.parentNode) bar.parentNode.removeChild(bar);
        });
      }
    }

    navigator.serviceWorker.register('./sw.js').then(function (reg) {
      if (reg.waiting && navigator.serviceWorker.controller) {
        showSwUpdateBanner(reg.waiting);
      }
      reg.addEventListener('updatefound', function () {
        var installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', function () {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            showSwUpdateBanner(installing);
          }
        });
      });
    }).catch(function () {});
  });
})();
