// esconde o editor antes da primeira pintura, pra não dar spoiler
(function () {
  var h = location.hash || "";
  var received = h.indexOf("#c=") === 0 || h.indexOf("#s=") === 0 ||
    /^\/carta\/[A-Za-z0-9_-]+\/?$/.test(location.pathname || "");
  if (received) {
    document.documentElement.classList.add("recipient-mode");
    document.title = "Você recebeu uma cartinha";
  }
})();
