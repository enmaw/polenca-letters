(function () {
  "use strict";

  var FIELDS = [
    { out: "toOut", input: "toIn" },
    { out: "msgOut", input: "msgIn" },
    { out: "fromOut", input: "fromIn" }
  ];

  function isRecipient() {
    if (document.documentElement.classList.contains("recipient-mode")) return true;
    return !!(window.PolencaEditor && window.PolencaEditor.isRecipient &&
      window.PolencaEditor.isRecipient());
  }

  function focusField(input) {
    input.focus({ preventScroll: true });
    try {
      var end = input.value.length;
      input.setSelectionRange(end, end);
    } catch (e) {}
    setTimeout(function () {
      if (document.activeElement === input && input.scrollIntoView) {
        input.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }, 320);
  }

  function openTextTab(input) {
    if (isRecipient()) return;
    if (window.PolencaEditor && window.PolencaEditor.deselect) {
      window.PolencaEditor.deselect();
    }
    var mobile = window.matchMedia("(max-width: 760px)").matches;
    var tabBtn = document.getElementById("tabbtn-texto");
    var drawer = window.PolencaMobile;
    if (mobile && drawer && drawer.openDrawer) {
      if (drawer.isOpen() && drawer.tab() === "texto") {
      } else if (drawer.isOpen() && tabBtn) {
        tabBtn.click();
      } else {
        if (tabBtn && drawer.tab() !== "texto") tabBtn.click();
        drawer.openDrawer("texto", false);
      }
    } else if (tabBtn) {
      tabBtn.click();
    }
    focusField(input);
  }

  function syncTitles() {
    var recipient = isRecipient();
    FIELDS.forEach(function (field) {
      var el = document.getElementById(field.out);
      if (!el) return;
      if (recipient) el.removeAttribute("title");
      else el.setAttribute("title", "Toque pra editar");
    });
  }

  FIELDS.forEach(function (field) {
    var el = document.getElementById(field.out);
    var input = document.getElementById(field.input);
    if (!el || !input) return;
    el.addEventListener("click", function (e) {
      if (isRecipient()) return;
      e.stopPropagation();
      openTextTab(input);
    });
  });

  syncTitles();
  if (window.MutationObserver) {
    var titleObs = new MutationObserver(syncTitles);
    titleObs.observe(document.documentElement,
      { attributes: true, attributeFilter: ["class"] });
    if (document.body) titleObs.observe(document.body,
      { attributes: true, attributeFilter: ["class"] });
  }

  window.PolencaTextTap = {
    open: function (name) {
      for (var i = 0; i < FIELDS.length; i++) {
        if (FIELDS[i].input === name || FIELDS[i].out === name) {
          openTextTab(document.getElementById(FIELDS[i].input));
        }
      }
    }
  };
})();
