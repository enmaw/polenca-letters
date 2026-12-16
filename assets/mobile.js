(function () {
  "use strict";
  var mq = window.matchMedia("(max-width: 760px)");
  var panel = document.getElementById("editorPanel");
  var handle = document.getElementById("drawerHandle");
  var handleLbl = document.getElementById("drawerHandleLbl");
  var sendBtn = document.getElementById("mobileSendBtn");
  var letter = document.getElementById("letter");
  var hint = document.getElementById("stageHint");
  if (!panel || !handle) return;

  var CLOSED = 100;
  var open = false;
  var currentTab = "texto";
  var full = false;

  function vh() {
    return (window.visualViewport && window.visualViewport.height) ||
      window.innerHeight || 700;
  }
  function defaultH() { return Math.round(vh() * 0.48); }
  function fullH() {
    var alvo = Math.min(vh() * 0.86, vh() - 272);
    return Math.round(Math.min(vh() - 160,
      Math.max(defaultH() + 150, alvo)));
  }

  function syncEnvScale() {
    var wrap = document.getElementById("envLetterWrap");
    var clone = wrap && wrap.querySelector(".letter");
    var w = clone ? clone.getBoundingClientRect().width : 0;
    if (!(w > 0)) {
      w = Math.max(240, Math.min(460, window.innerWidth * 0.94,
        (vh() - 210) * 0.769));
    }
    document.documentElement.style.setProperty(
      "--env-letter-scale", String(Math.min(1, w / 480)));
  }

  function setDrawer(px) {
    px = Math.max(CLOSED, Math.min(fullH(), Math.round(px)));
    document.documentElement.style.setProperty("--drawer-h", px + "px");
    panel.style.height = mq.matches ? px + "px" : "";
    syncLetterScale();
  }
  function syncLetterScale() {
    if (!letter) return;
    var w = letter.getBoundingClientRect().width;
    if (w > 0) {
      document.documentElement.style.setProperty(
        "--letter-scale", String(Math.min(1, w / 480)));
    }
    if (!syncLetterScale.busy) {
      syncLetterScale.busy = true;
      window.dispatchEvent(new Event("resize"));
      syncLetterScale.busy = false;
    }
  }
  if (letter && window.ResizeObserver) {
    new ResizeObserver(function () { syncLetterScale(); }).observe(letter);
  }
  if (letter) letter.addEventListener("transitionend", syncLetterScale);
  /* gaveta terminou de mexer: realinha a selecao do sticker */
  panel.addEventListener("transitionend", syncLetterScale);

  var TAB_NAMES = {
    texto: "Texto", papel: "Papel", letra: "Letra", stickers: "Stickers",
    temas: "Temas", envelope: "Envelope", enviar: "Enviar"
  };
  function render() {
    if (drag && mq.matches) return;
    panel.classList.toggle("drawer-open", open && mq.matches);
    panel.classList.toggle("drawer-full", open && full && mq.matches);
    if (mq.matches) handle.setAttribute("aria-expanded", open ? "true" : "false");
    else handle.removeAttribute("aria-expanded");
    handle.setAttribute("aria-label", open
      ? "Fechar a gaveta de ferramentas"
      : "Abrir a gaveta de ferramentas");
    if (handleLbl) {
      handleLbl.textContent = open
        ? (TAB_NAMES[currentTab] || "Ferramentas") + " — puxe pra fechar"
        : "Ferramentas";
    }
    if (sendBtn) {
      if (mq.matches) sendBtn.setAttribute("aria-expanded",
        open && currentTab === "enviar" ? "true" : "false");
      else sendBtn.removeAttribute("aria-expanded");
      sendBtn.classList.toggle("active", open && currentTab === "enviar");
    }
    document.querySelectorAll(".tabs button").forEach(function (b) {
      if (mq.matches) b.setAttribute("aria-expanded",
        open && b.dataset.tab === currentTab ? "true" : "false");
      else b.removeAttribute("aria-expanded");
    });
    if (!mq.matches) {
      panel.style.height = "";
      document.documentElement.style.removeProperty("--drawer-h");
      syncLetterScale();
    } else {
      setDrawer(open ? (full ? fullH() : defaultH()) : CLOSED);
    }
  }
  function deselect() {
    if (window.PolencaEditor && window.PolencaEditor.deselect) {
      window.PolencaEditor.deselect();
    }
  }
  function resetTabScroll(tab) {
    var page = document.getElementById("tab-" + (tab || currentTab));
    if (page) page.scrollTop = 0;
  }
  function openDrawer(tab, makeFull) {
    deselect();
    var next = tab || currentTab;
    var fresh = !open || next !== currentTab;
    currentTab = next;
    open = true;
    full = !!makeFull;
    render();
    if (fresh) resetTabScroll(currentTab);
  }
  function closeDrawer() { open = false; full = false; render(); }

  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      if (!mq.matches) {
        currentTab = b.dataset.tab;
        panel.scrollTop = 0;
        return;
      }
      if (open && currentTab === b.dataset.tab) closeDrawer();
      else openDrawer(b.dataset.tab, false);
    });
  });

  if (sendBtn) {
    sendBtn.addEventListener("click", function () {
      if (open && currentTab === "enviar") { closeDrawer(); return; }
      var tabBtn = document.getElementById("tabbtn-enviar");
      if (tabBtn) tabBtn.click();
      if (!open) openDrawer("enviar", false);
    });
  }

  var drag = null;
  // velocidade por janela de ~100ms, senão o flick volta pra metade
  function dragVelocity() {
    var pts = drag.pts, now = pts[pts.length - 1].t, first = pts[0];
    for (var i = pts.length - 1; i >= 0; i--) {
      if (now - pts[i].t <= 110) first = pts[i]; else break;
    }
    var dt = now - first.t;
    return dt >= 24 ? (pts[pts.length - 1].y - first.y) / dt : 0;
  }
  function dragMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (e.cancelable) e.preventDefault();
    drag.pts.push({ y: e.clientY, t: Date.now() });
    if (drag.pts.length > 24) drag.pts.shift();
    var dy = drag.y - e.clientY;
    if (Math.abs(dy) > 6) drag.moved = true;
    if (drag.moved) setDrawer(drag.h + dy);
  }
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== undefined && e.pointerId !== drag.pid)) return;
    var wasDrag = drag.moved;
    var vy = wasDrag ? dragVelocity() : 0;
    var totalDy = drag.y - drag.pts[drag.pts.length - 1].y;
    var h = parseFloat(document.documentElement.style.getPropertyValue("--drawer-h")) ||
      panel.getBoundingClientRect().height;
    drag = null;
    panel.classList.remove("drawer-dragging");
    window.removeEventListener("pointermove", dragMove);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", endDrag);
    handle.removeEventListener("pointermove", dragMove);
    handle.removeEventListener("pointerup", endDrag);
    handle.removeEventListener("pointercancel", endDrag);
    if (!wasDrag) {
      if (open) closeDrawer(); else openDrawer(currentTab, false);
      return;
    }
    if (h >= fullH() - 48 || (vy < -0.32 && totalDy > 24)) {
      openDrawer(currentTab, true); return;
    }
    if (vy > 0.4 && totalDy < -24) {
      if (full && h > defaultH() + 24) openDrawer(currentTab, false);
      else closeDrawer();
      return;
    }
    if (h < CLOSED + 60) closeDrawer();
    else if (h > defaultH() + 40) openDrawer(currentTab, true);
    else openDrawer(currentTab, false);
  }
  handle.addEventListener("pointerdown", function (e) {
    if (!mq.matches || drag) return;
    if (e.cancelable) e.preventDefault();
    drag = {
      pid: e.pointerId,
      y: e.clientY,
      pts: [{ y: e.clientY, t: Date.now() }],
      h: parseFloat(document.documentElement.style.getPropertyValue("--drawer-h")) || panel.getBoundingClientRect().height,
      moved: false
    };
    panel.classList.add("drawer-dragging");
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
    handle.addEventListener("pointermove", dragMove, { passive: false });
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);
    window.addEventListener("pointermove", dragMove, { passive: false });
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  });
  handle.addEventListener("click", function (e) {
    e.preventDefault();
    if (e.detail === 0 && mq.matches) {
      if (open) closeDrawer(); else openDrawer(currentTab, false);
    }
  });
  handle.addEventListener("keydown", function (e) {
    if (!mq.matches) return;
    if (e.key === "ArrowUp") { e.preventDefault(); openDrawer(currentTab, true); }
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (full) openDrawer(currentTab, false); else closeDrawer();
    }
  });

  var stkPage = document.getElementById("tab-stickers");
  var polaroid = stkPage && stkPage.querySelector(".polaroid-block");
  var stkGrid = document.getElementById("stickerGrid");
  function orderStickers() {
    if (!stkPage || !polaroid || !stkGrid) return;
    if (mq.matches) {
      if (polaroid.previousElementSibling !== stkGrid)
        stkGrid.after(polaroid);
    } else if (stkPage.firstElementChild !== polaroid) {
      stkPage.prepend(polaroid);
    }
  }
  orderStickers();
  if (mq.addEventListener) mq.addEventListener("change", orderStickers);
  /* repaint ao parar de rolar os stickers */
  if (stkPage) {
    var stkScrollT = null;
    stkPage.addEventListener("scroll", function () {
      clearTimeout(stkScrollT);
      stkScrollT = setTimeout(function () {
        if (!stkPage.classList.contains("show")) return;
        stkPage.style.transform = "translateZ(0)";
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            stkPage.style.transform = "";
          });
        });
      }, 140);
    }, { passive: true });
  }

  document.addEventListener("click", function (e) {
    if (!mq.matches || !open) return;
    var t = e.target;
    if (t.closest && (t.closest(".stk-btn") || t.closest(".theme-stickers button"))) {
      /* fecha sem animar: o sticker nasce ja no tamanho final,
         com caixa/alcas/barra alinhadas (sem esperar a gaveta) */
      panel.classList.add("drawer-instant");
      closeDrawer();
      syncLetterScale();
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          panel.classList.remove("drawer-instant");
          syncLetterScale();
        });
      });
    }
  }, true);
  var photoIn = document.getElementById("photoIn");
  if (photoIn) photoIn.addEventListener("change", function () {
    if (mq.matches && photoIn.files && photoIn.files.length) setTimeout(closeDrawer, 350);
  });

  function proxy(fromId, toId) {
    var from = document.getElementById(fromId);
    var to = document.getElementById(toId);
    if (from && to) from.addEventListener("click", function () { to.click(); });
  }
  proxy("mobileDownloadBtn", "downloadBtn");
  proxy("mobileShareBtn", "shareBtn");
  proxy("mobileEnvelopeBtn", "envelopeBtn");
  proxy("mobileUndoBtn", "undoBtn");
  proxy("mobileRedoBtn", "redoBtn");

  function syncUndo() {
    var pairs = [["mobileUndoBtn", "undoBtn"], ["mobileRedoBtn", "redoBtn"]];
    pairs.forEach(function (p) {
      var m = document.getElementById(p[0]);
      var o = document.getElementById(p[1]);
      if (m && o) m.disabled = o.disabled;
    });
  }
  ["undoBtn", "redoBtn"].forEach(function (id) {
    var o = document.getElementById(id);
    if (o && window.MutationObserver) {
      new MutationObserver(syncUndo).observe(o, { attributes: true });
    }
  });
  syncUndo();

  var acctBtn = document.getElementById("mobileAccountBtn");
  var acctLbl = document.getElementById("mobileAccountLbl");
  function syncAccount() {
    var bar = document.getElementById("accountBar");
    if (!acctLbl || !bar) return;
    if (bar.dataset.state === "logged-in") {
      acctLbl.textContent = "Conta";
      acctBtn.setAttribute("aria-label", "Abrir minha conta");
      acctBtn.title = "Minha conta";
    } else {
      acctLbl.textContent = "Entrar";
      acctBtn.setAttribute("aria-label", "Entrar ou criar conta");
      acctBtn.title = "Entrar";
    }
  }
  if (acctBtn) {
    acctBtn.addEventListener("click", function () {
      var bar = document.getElementById("accountBar");
      var target = bar && (bar.querySelector(".account-btn"));
      if (target) target.click();
    });
  }
  var acctTimer = setInterval(function () {
    var bar = document.getElementById("accountBar");
    if (!bar) return;
    clearInterval(acctTimer);
    syncAccount();
    if (window.MutationObserver) {
      new MutationObserver(syncAccount).observe(bar, { childList: true, subtree: true });
    }
  }, 300);
  setTimeout(function () { clearInterval(acctTimer); }, 10000);

  function syncViewport() {
    if (syncLetterScale.busy || drag) return;
    document.documentElement.style.setProperty("--vvh", vh() + "px");
    var kb = mq.matches &&
      window.visualViewport &&
      window.innerHeight - window.visualViewport.height > 120;
    document.body.classList.toggle("kb-open", !!kb);
    if (mq.matches) render();
    else syncLetterScale();
    syncEnvScale();
  }
  var envOverlay = document.getElementById("envOverlay");
  var envWrap = document.getElementById("envLetterWrap");
  if (window.MutationObserver && (envOverlay || envWrap)) {
    var envObs = new MutationObserver(function () {
      if (window.requestAnimationFrame) requestAnimationFrame(syncEnvScale);
      else syncEnvScale();
    });
    if (envOverlay) envObs.observe(envOverlay,
      { attributes: true, attributeFilter: ["class"] });
    if (envWrap) envObs.observe(envWrap,
      { attributes: true, attributeFilter: ["class"], childList: true });
  }
  if (envWrap && window.ResizeObserver) {
    new ResizeObserver(function () { syncEnvScale(); }).observe(envWrap);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  window.addEventListener("resize", syncViewport);
  ["toIn", "msgIn", "fromIn"].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("focus", function () {
      if (mq.matches && !open) openDrawer("texto", false);
      setTimeout(syncViewport, 250);
    });
    el.addEventListener("blur", function () { setTimeout(syncViewport, 250); });
  });

  var desk = document.querySelector(".desk");
  if (desk) {
    desk.addEventListener("pointerdown", function (e) {
      if (!mq.matches) return;
      if (e.target.closest && e.target.closest(".item")) return;
      deselect();
    });
  }

  var touches = 0;
  try { touches = +(localStorage.getItem("polenca-hint-touches") || 0); } catch (e) {}
  function applyHint() {
    if (hint) hint.classList.toggle("hint-gone", touches >= 3);
  }
  if (letter) {
    letter.addEventListener("pointerdown", function () {
      touches++;
      try { localStorage.setItem("polenca-hint-touches", String(touches)); } catch (e) {}
      applyHint();
    });
  }
  applyHint();

  if (mq.addEventListener) mq.addEventListener("change", render);
  syncViewport();
  render();

  window.PolencaMobile = {
    isOpen: function () { return open; },
    tab: function () { return currentTab; },
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    syncViewport: syncViewport,
    syncAccount: syncAccount,
    syncEnvScale: syncEnvScale,
    resetTabScroll: resetTabScroll
  };
})();
