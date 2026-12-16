// extras da cartinha: letra, washi, envelope e guardar
(function () {
  var FONTS = [["caveat", "Caveat"], ["patrick", "Patrick Hand"], ["gaegu", "Gaegu"],
    ["indie", "Indie Flower"], ["kalam", "Kalam"], ["shadows", "Shadows Into Light"],
    ["gochi", "Gochi Hand"], ["sacramento", "Sacramento"], ["amatic", "Amatic SC"], ["neucha", "Neucha"]];
  var FAM = { caveat: "Caveat", patrick: "Patrick Hand", gaegu: "Gaegu", indie: "Indie Flower",
    kalam: "Kalam", shadows: "Shadows Into Light", gochi: "Gochi Hand",
    sacramento: "Sacramento", amatic: "Amatic SC", neucha: "Neucha" };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function state() { return window.PolencaEditor ? PolencaEditor.getState() : {}; }
  function patch(fn) { if (window.PolencaEditor) PolencaEditor.patch(fn); }
  function group(parent, label) {
    var l = el("label", "field", label);
    parent.appendChild(l);
    var box = el("div", "extra-row");
    parent.appendChild(box);
    return box;
  }
  // fileira de opcoes que marca a atual
  // op: [valor, rotulo, fonte, amostra de cor, imagem]
  function choices(box, key, options) {
    options.forEach(function (op) {
      var b = el("button", "extra-chip");
      b.type = "button";
      b.dataset.val = op[0] == null ? "" : String(op[0]);
      if (op[4]) {
        var img = el("img", "chip-img");
        img.src = op[4]; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
        b.appendChild(img);
      }
      if (op[3]) {
        var sw = el("span", "chip-sw");
        sw.style.background = op[3];
        b.appendChild(sw);
      }
      if (op[2]) {
        var sample = el("span", "chip-sample", "cartinha");
        sample.style.fontFamily = "'" + op[2] + "', cursive";
        b.appendChild(sample);
        b.appendChild(el("span", "chip-name", op[1]));
      } else {
        b.appendChild(document.createTextNode(op[1]));
      }
      b.addEventListener("click", function () {
        patch(function (s) { s[key] = op[0]; });
        refresh();
      });
      box.appendChild(b);
    });
    box.dataset.key = key;
    return box;
  }
  var boxes = [];
  function refresh() {
    var s = state();
    boxes.forEach(function (box) {
      var cur = s[box.dataset.key];
      box.querySelectorAll(".extra-chip").forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.val === (cur == null ? "" : String(cur)) ? "true" : "false");
      });
    });
    document.querySelectorAll("#paperGrid .swatch").forEach(function (b) {
      var lock = b.querySelector(".paper-lock");
      if (!lock) return;
      var need = +lock.textContent || 0;
      var stamps = window.PolencaEditor ? PolencaEditor.getStamps().count : 0;
      var logged = !!(window.PolencaAuth && PolencaAuth.userId);
      lock.hidden = logged && stamps >= need;
      b.classList.toggle("paper-locked", !lock.hidden);
    });
  }

  function buildControls() {
    var letra = document.getElementById("tab-letra");
    if (letra && !document.getElementById("extraLetra")) {
      var wrap = el("div"); wrap.id = "extraLetra";
      boxes.push(choices(group(wrap, "Espaçamento das linhas"), "lineSpacing",
        [["apertado", "Apertado"], ["normal", "Normal"], ["solto", "Solto"]]));
      boxes.push(choices(group(wrap, "Fonte da assinatura"), "signFont",
        [[null, "Igual à mensagem"]].concat(FONTS.map(function (f) { return [f[0], f[1], f[1]]; }))));
      boxes.push(choices(group(wrap, "Fita washi na folha"), "washi",
        [[null, "Sem fita"], ["rosa", "Rosa", null, "repeating-linear-gradient(90deg,rgba(244,164,190,.8) 0 8px,rgba(255,255,255,.6) 8px 10px)"],
         ["menta", "Menta", null, "repeating-linear-gradient(90deg,rgba(140,220,185,.8) 0 8px,rgba(255,255,255,.6) 8px 10px)"],
         ["azul", "Azul", null, "repeating-linear-gradient(90deg,rgba(150,195,240,.85) 0 8px,rgba(255,255,255,.6) 8px 10px)"],
         ["amarelo", "Amarelo", null, "repeating-linear-gradient(90deg,rgba(255,214,120,.9) 0 8px,rgba(255,255,255,.6) 8px 10px)"],
         ["xadrez", "Xadrezinho", null, "repeating-linear-gradient(90deg,rgba(244,150,180,.65) 0 7px,rgba(255,255,255,.75) 7px 14px),repeating-linear-gradient(180deg,rgba(244,150,180,.5) 0 5px,rgba(255,255,255,.6) 5px 10px)"]]));
      boxes.push(choices(group(wrap, "Carimbo de data na folha"), "postmarkOn",
        [[false, "Sem carimbo"], [true, "Com carimbo"]]));
      letra.appendChild(wrap);
    }
    var env = document.getElementById("tab-envelope");
    if (env && !document.getElementById("extraEnvelope")) {
      var w2 = el("div"); w2.id = "extraEnvelope";
      boxes.push(choices(group(w2, "Cor do envelope"), "envColor",
        [["rosa", "Rosa", null, "#f6b8c6"], ["creme", "Creme", null, "#f1e2c8"],
         ["azul", "Azul", null, "#a9c9e8"], ["verde", "Verde", null, "#a9d6b4"],
         ["lilas", "Lilás", null, "#cdb2e2"]]));
      boxes.push(choices(group(w2, "Lacre de cera"), "seal",
        [[null, "Sem lacre"],
         ["coracao", "Coração", null, null, "assets/seals/cera-coracao-fofo.png"],
         ["flor", "Florzinha", null, null, "assets/seals/cera-flor-fofo.png"],
         ["estrela", "Lua e estrela", null, null, "assets/seals/cera-estrela-fofo.png"],
         ["pata", "Patinha", null, null, "assets/seals/cera-pata-fofo.png"]]));
      boxes.push(choices(group(w2, "Fonte do nome no envelope"), "envFont",
        [[null, "Padrão (Caveat)", "Caveat"]].concat(FONTS.map(function (f) { return [f[0], f[1], f[1]]; }))));
      var dateTitle = env.querySelectorAll(".section-title");
      env.insertBefore(w2, dateTitle[dateTitle.length - 1] || null);
    }
    refresh();
  }

  function postmarkText(s) {
    var d = s.schedule ? new Date(s.schedule) : new Date();
    if (isNaN(d)) d = new Date();
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  }

  window.PolencaExtra = {
    render: function (s) {
      var letter = document.getElementById("letter");
      if (letter) {
        letter.dataset.washi = s.washi || "";
        var pm = letter.querySelector(".letter-postmark");
        if (!pm) {
          pm = el("div", "letter-postmark");
          pm.innerHTML = "<span>POLENCA</span><span class=\"pm-date\"></span><span>★ LETTERS ★</span>";
          letter.appendChild(pm);
        }
        pm.hidden = !s.postmarkOn;
        var badge = letter.querySelector(".schedule-badge");
        if (badge) badge.style.display = s.postmarkOn ? "" : "none";
        pm.querySelector(".pm-date").textContent = postmarkText(s);
      }
      window.PolencaExtra.envelope(s);
      refresh();
    },
    envelope: function (s) {
      var env = document.getElementById("envelope");
      if (env) env.dataset.color = s.envColor || "rosa";
      var seal = document.querySelector(".env-seal");
      if (seal) {
        if (s.seal) {
          seal.src = "assets/seals/cera-" + s.seal + "-fofo.png";
          seal.hidden = false;
          seal.classList.add("wax");
        } else {
          seal.hidden = true;
          seal.classList.remove("wax");
        }
      }
      var addr = document.getElementById("envAddress");
      if (addr) {
        addr.textContent = String(s.to || "").trim() || "Para você";
        addr.style.fontFamily = s.envFont ? "'" + FAM[s.envFont] + "', cursive" : "";
      }
      var from = document.getElementById("envFrom");
      if (from) {
        var remetente = String(s.from || "").trim();
        var limpo = remetente.replace(/^(com\s+carinho|com\s+amor|com\s+saudade|beijos|abraços|atenciosamente|de)\s*[:,]?\s+/i, "");
        if (limpo && limpo !== remetente) remetente = limpo;
        from.textContent = remetente ? "De: " + remetente : "";
      }
      var stamp = document.getElementById("envStampImg");
      if (stamp && s.stamp) {
        var src = "assets/stickers/" + s.stamp + ".png";
        if (stamp.getAttribute("src") !== src) stamp.src = src;
      }
      var pmDate = document.getElementById("envPostmarkDate");
      if (pmDate) pmDate.textContent = postmarkText(s);
    },
    png: function (a, s, n) {
      var e = a.canvas.width, t = a.canvas.height;
      if (s.washi) {
        var cores = { rosa: "rgba(244,164,190,.55)", menta: "rgba(140,220,185,.55)",
          azul: "rgba(150,195,240,.55)", amarelo: "rgba(255,214,120,.65)" };
        a.save();
        if (s.washi === "xadrez") {
          a.fillStyle = "rgba(244,150,180,.35)";
          a.fillRect(0, 0, e, 24 * n); a.fillRect(0, t - 24 * n, e, 24 * n);
          a.fillStyle = "rgba(255,255,255,.45)";
          for (var x = 0; x < e; x += 44 * n) { a.fillRect(x, 0, 22 * n, 24 * n); a.fillRect(x, t - 24 * n, 22 * n, 24 * n); }
        } else {
          a.fillStyle = cores[s.washi] || cores.rosa;
          a.fillRect(0, 0, e, 24 * n); a.fillRect(0, t - 24 * n, e, 24 * n);
        }
        a.restore();
      }
      if (s.postmarkOn) {
        a.save();
        a.translate(e - 70 * n, 66 * n); a.rotate(-0.14);
        a.strokeStyle = "rgba(90,60,40,.75)"; a.lineWidth = 2.5 * n;
        a.beginPath(); a.arc(0, 0, 38 * n, 0, 7); a.stroke();
        a.beginPath(); a.arc(0, 0, 31 * n, 0, 7); a.stroke();
        a.fillStyle = "rgba(90,60,40,.85)"; a.textAlign = "center"; a.textBaseline = "middle";
        a.font = "700 " + 11 * n + "px 'Special Elite', monospace";
        a.fillText("POLENCA", 0, -15 * n);
        a.fillText(postmarkText(s), 0, 0);
        a.fillText("★ LETTERS ★", 0, 15 * n);
        a.restore();
      }
    }
  };

  // na aba Envelope, o envelope de verdade fica na mesa pra customizar vendo
  var envPreview = null, envHome = null, envNext = null, deskEl = null;
  function restoreEnvelope() {
    var env = document.getElementById("envelope");
    if (!env || !envPreview || env.parentNode !== envPreview) return;
    envHome.insertBefore(env, envNext);
    env.tabIndex = 0;
    envPreview.hidden = true;
    if (deskEl) deskEl.classList.remove("show-envelope");
  }
  function syncPreview() {
    var env = document.getElementById("envelope");
    if (!env || !envPreview) return;
    var tab = document.querySelector('.tabs button[aria-selected="true"]');
    var panel = document.getElementById("editorPanel");
    var overlay = document.getElementById("envOverlay");
    var mobile = window.matchMedia("(max-width: 760px)").matches;
    var recipient = document.body.classList.contains("recipient") ||
      (window.PolencaEditor && PolencaEditor.isRecipient());
    var want = tab && tab.dataset.tab === "envelope" && !recipient &&
      !(overlay && overlay.classList.contains("show"));
    if (!want) { restoreEnvelope(); return; }
    if (env.parentNode !== envPreview) {
      if (window.PolencaEditor) PolencaEditor.deselect();
      env.classList.remove("open", "out", "gone");
      envPreview.appendChild(env);
      env.tabIndex = -1;
    }
    envPreview.hidden = false;
    if (deskEl) deskEl.classList.add("show-envelope");
    window.PolencaExtra.envelope(state());
  }
  function buildPreview() {
    deskEl = document.querySelector(".desk");
    var env = document.getElementById("envelope");
    if (!deskEl || !env || document.getElementById("envPreview")) return;
    envHome = env.parentNode;
    envNext = document.getElementById("envLetterWrap");
    envPreview = el("div", "env-preview");
    envPreview.id = "envPreview";
    envPreview.hidden = true;
    envPreview.setAttribute("aria-hidden", "true");
    deskEl.appendChild(envPreview);
    // ver envelope: devolve pro overlay antes de abrir
    document.addEventListener("click", function (e) {
      if (e.target.closest &&
          e.target.closest("#envelopeBtn, #mobileEnvelopeBtn")) {
        restoreEnvelope();
      }
    }, true);
    // campos que nao passam pelo render geral
    ["toIn", "fromIn"].forEach(function (id) {
      var n = document.getElementById(id);
      if (n) n.addEventListener("input", function () {
        window.PolencaExtra.envelope(state());
      });
    });
    ["scheduleIn", "clearScheduleBtn", "stampRow", "collectionGrid"].forEach(function (id) {
      var n = document.getElementById(id);
      if (n) n.addEventListener(id === "scheduleIn" ? "change" : "click", function () {
        window.PolencaExtra.envelope(state());
      });
    });
    if (window.MutationObserver) {
      var obs = new MutationObserver(syncPreview);
      var panel = document.getElementById("editorPanel");
      var overlay = document.getElementById("envOverlay");
      if (panel) obs.observe(panel, { attributes: true, attributeFilter: ["class"] });
      if (overlay) obs.observe(overlay, { attributes: true, attributeFilter: ["class"] });
      obs.observe(document.body, { attributes: true, attributeFilter: ["class"] });
      document.querySelectorAll(".tabs button").forEach(function (b) {
        obs.observe(b, { attributes: true, attributeFilter: ["aria-selected"] });
      });
    }
    window.addEventListener("resize", syncPreview);
    syncPreview();
  }

  // guardar a cartinha recebida
  function buildSave() {
    var actions = document.querySelector(".env-actions");
    if (!actions || document.getElementById("envSaveBtn")) return;
    var b = el("button", "btn", "Guardar");
    b.type = "button"; b.id = "envSaveBtn"; b.hidden = true;
    var img = el("img", "icn"); img.src = "assets/icons/inbox.png"; img.alt = "";
    b.insertBefore(img, b.firstChild);
    b.addEventListener("click", function () {
      var token = window.PolencaAuth && PolencaAuth.accessToken;
      if (!token) {
        window.dispatchEvent(new CustomEvent("polenca:login-request"));
        return;
      }
      b.disabled = true;
      fetch("https://aiwehdjwrtngjfibodcl.supabase.co/functions/v1/account", {
        method: "POST",
        headers: { apikey: "sb_publishable_sRB6wUOMv6y4rpcJgsL4Rw_LDhewCFr",
          "content-type": "application/json", authorization: "Bearer " + token },
        body: JSON.stringify({ action: "save-letter", payload: state() }),
        credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store"
      }).then(function (r) {
        if (!r.ok) throw new Error("save");
        b.textContent = "Guardada ✓";
        if (window.PolencaEditor) PolencaEditor.toast("Cartinha guardada na sua conta.");
      }).catch(function () {
        b.disabled = false;
        if (window.PolencaEditor) PolencaEditor.toast("Não deu pra guardar agora.");
      });
    });
    actions.insertBefore(b, actions.firstChild);
    // so aparece pra quem recebeu
    setInterval(function () {
      b.hidden = !(window.PolencaEditor && PolencaEditor.isRecipient());
    }, 800);
  }

  // novidades
  var NOVIDADES = [
    { id: "2026-12-16f", quando: "16 de dezembro", texto: "Os lacres de cera ficaram mais fofinhos: coração rosa, florzinha, lua com estrela e patinha verde. Espia na aba Envelope." },
    { id: "2026-12-16e", quando: "16 de dezembro", texto: "Na aba Envelope, agora o envelope fica na mesa enquanto você escolhe selo, cor e lacre. Bem mais fácil de ver como ele vai chegar." },
    { id: "2026-12-16d", quando: "16 de dezembro", texto: "Letra nova pra escolher, tinta de caneta com nome, fita washi na folha, envelope colorido com lacre de cera e um cantinho pra guardar as cartinhas que você recebe. Dá uma olhada!" },
    { id: "2026-12-16c", quando: "16 de dezembro", texto: "Papéis novos na aba Papel: caderno rosa, fichário, rendado, mapa antigo e mais." },
    { id: "2026-12-16b", quando: "16 de dezembro", texto: "Chegaram os temas do ano todo: Ano Novo, Carnaval, Dia das Mães, Festa Junina e Halloween. Na época de cada um, o site já abre vestindo ele." },
    { id: "2026-12-16a", quando: "16 de dezembro", texto: "Um monte de stickers novos do Snoopy, do Keroppi e do Pochacco, e enfeitinhos novos também." },
    { id: "2026-12-15c", quando: "15 de dezembro", texto: "Até o dia 25 o site abre no tema de Natal, pra já entrar no clima." },
    { id: "2026-12-15b", quando: "15 de dezembro", texto: "Agora dá pra criar conta (se quiser) e guardar seu rascunho, sua coleção de selos e seus links." },
    { id: "2026-12-15a", quando: "15 de dezembro", texto: "Dá pra mandar a cartinha por link com QR code, ela chega num envelope que abre, e também dá pra imprimir e dobrar em casa." }
  ];
  function buildNews() {
    var chave = "polenca-novidades-v1", visto = null, jaUsava = false;
    try {
      visto = localStorage.getItem(chave);
      jaUsava = !!(localStorage.getItem("cartinhas-selos-v1") || localStorage.getItem("polenca-links-locais-v1"));
    } catch (e) {}
    var temNova = visto !== NOVIDADES[0].id;
    function pontinho() {
      ["newsDot", "mobileNewsDot"].forEach(function (id) {
        var n = document.getElementById(id);
        if (n) n.hidden = !temNova;
      });
    }
    function abrir() {
      var ul = document.getElementById("newsList");
      ul.innerHTML = "";
      NOVIDADES.forEach(function (n) {
        var li = el("li");
        li.appendChild(el("span", "news-when", n.quando));
        li.appendChild(document.createTextNode(n.texto));
        ul.appendChild(li);
      });
      var ov = document.getElementById("newsOverlay");
      ov.classList.add("show");
      var sheet=ov.querySelector(".news-sheet"); if(sheet)sheet.scrollTop=0; ul.scrollTop=0;
      document.getElementById("newsCloseBtn").focus({preventScroll:true});
      temNova = false; pontinho();
      try { localStorage.setItem(chave, NOVIDADES[0].id); } catch (e) {}
    }
    function fechar() { document.getElementById("newsOverlay").classList.remove("show"); }
    ["newsBtn", "mobileNewsBtn"].forEach(function (id) {
      var n = document.getElementById(id);
      if (n) n.addEventListener("click", abrir);
    });
    document.getElementById("newsCloseBtn").addEventListener("click", fechar);
    var x = document.getElementById("newsXBtn");
    if (x) x.addEventListener("click", fechar);
    document.getElementById("newsOverlay").addEventListener("click", function (e) {
      if (e.target === this) fechar();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") fechar();
    });
    pontinho();
  }

  function syncPrint() {
    var s = state(), net = document.querySelector(".env-net");
    if (!net) return;
    net.dataset.color = s.envColor || "rosa";
    var addr = document.getElementById("printAddr");
    if (addr) addr.style.fontFamily = s.envFont ? "'" + FAM[s.envFont] + "', cursive" : "";
    var seal = net.querySelector(".nf-seal");
    if (s.seal) {
      if (!seal) {
        seal = el("img", "nf-seal"); seal.alt = "";
        net.querySelector(".net-front").appendChild(seal);
      }
      seal.src = "assets/seals/cera-" + s.seal + "-fofo.png";
      seal.hidden = false;
    } else if (seal) seal.hidden = true;
  }
  var printOv = document.getElementById("printOverlay");
  if (printOv && window.MutationObserver) {
    new MutationObserver(function () {
      if (!printOv.classList.contains("show")) return;
      syncPrint();
      /* sempre abre no topo, na folha 1 (quem rola e o printScaleWrap) */
      var wrap = document.getElementById("printScaleWrap");
      printOv.scrollTop = 0;
      if (wrap) wrap.scrollTop = 0;
      requestAnimationFrame(function () {
        printOv.scrollTop = 0;
        if (wrap) wrap.scrollTop = 0;
      });
    }).observe(printOv, { attributes: true, attributeFilter: ["class"] });
  }

  buildControls();
  buildPreview();
  buildSave();
  buildNews();
  if (window.PolencaEditor) PolencaExtra.render(state());
})();
