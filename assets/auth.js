(function () {
  "use strict";
  var SUPABASE_URL = "https://aiwehdjwrtngjfibodcl.supabase.co";
  var PUBLISHABLE_KEY = "sb_publishable_sRB6wUOMv6y4rpcJgsL4Rw_LDhewCFr";
  var SESSION_KEY = "polenca-auth-v1";
  var LOCAL_LINKS_KEY = "polenca-links-locais-v1";
  var DRAFT_OWNER_KEY = "polenca-draft-owner-v1";

  var isRecipient = document.documentElement.classList.contains("recipient-mode");

  var session = null;
  var refreshTimer = null;
  var accountData = null;
  var draftTimer = null, stampsTimer = null;
  var lastDraftSentHash = "", lastStampsSentHash = "";
  var syncNote = "";
  var recoverySession = null;

  function nowSec() { return Math.floor(Date.now() / 1000); }

  function loadSession() {
    try {
      var raw = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (raw && typeof raw.access_token === "string" &&
          typeof raw.refresh_token === "string" &&
          raw.user && typeof raw.user.id === "string") return raw;
    } catch (e) { }
    return null;
  }

  function saveSession(s) {
    session = s;
    try {
      if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { }
    scheduleRefresh();
    renderAccount();
    syncPublicApi();
    if (window.PolencaEditor) window.PolencaEditor.refreshStamps();
    if (s) loadAccount();
    else accountData = null;
  }

  function syncPublicApi() {
    window.PolencaAuth = {
      accessToken: session && session.expires_at > nowSec() ? session.access_token : null,
      userId: session ? session.user.id : null
    };
  }

  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("show"); }, 4200);
  }

  function authFetch(path, opts) {
    opts = opts || {};
    var headers = { apikey: PUBLISHABLE_KEY, "content-type": "application/json" };
    if (opts.bearer) headers.authorization = "Bearer " + opts.bearer;
    return fetch(SUPABASE_URL + path, {
      method: opts.method || "POST",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store"
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var err = new Error("auth failed");
          err.status = res.status;
          err.data = data;
          throw err;
        }
        return data;
      });
    });
  }

  function sessionFromTokens(accessToken, refreshToken, expiresIn, user) {
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: nowSec() + (Number(expiresIn) || 3600),
      user: { id: user.id, email: user.email || "" }
    };
  }

  function fetchUser(accessToken) {
    return authFetch("/auth/v1/user", { method: "GET", bearer: accessToken });
  }

  function refreshSession() {
    if (!session) return Promise.resolve(false);
    var refreshToken = session.refresh_token;
    return authFetch("/auth/v1/token?grant_type=refresh_token", {
      body: { refresh_token: refreshToken }
    }).then(function (data) {
      if (!data || !data.access_token || !data.user) throw new Error("bad refresh");
      saveSession(sessionFromTokens(
        data.access_token, data.refresh_token || refreshToken,
        data.expires_in, data.user));
      return true;
    }).catch(function () {
      saveSession(null);
      return false;
    });
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    if (!session) return;
    var ms = Math.max(5000, (session.expires_at - nowSec() - 60) * 1000);
    refreshTimer = setTimeout(refreshSession, ms);
  }

  function ensureFreshToken() {
    if (!session) return Promise.resolve(null);
    if (session.expires_at > nowSec() + 30) {
      syncPublicApi();
      return Promise.resolve(session.access_token);
    }
    return refreshSession().then(function (ok) {
      return ok && session ? session.access_token : null;
    });
  }

  function handleAuthReturn() {
    var hash = location.hash || "";
    if (hash.indexOf("#access_token=") !== 0 && hash.indexOf("#error") !== 0) return false;
    var params = new URLSearchParams(hash.slice(1));
    // tira os tokens da barra de endereço
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (params.get("error") || params.get("error_description")) {
      var code = params.get("error_code") || "";
      toast(code === "otp_expired" || /expired|invalid/i.test(params.get("error_description") || "")
        ? "Link expirado. Peça um novo."
        : "Não deu. Tente de novo.");
      return true;
    }
    var accessToken = params.get("access_token");
    var refreshToken = params.get("refresh_token");
    if (!accessToken || !refreshToken) return true;
    if (params.get("type") === "recovery") {
      recoverySession = {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: params.get("expires_in")
      };
      if (recoveryOverlay) showOverlay(recoveryOverlay);
      var field = document.getElementById("recoveryPassword");
      if (field) field.focus();
      return true;
    }
    fetchUser(accessToken).then(function (user) {
      saveSession(sessionFromTokens(
        accessToken, refreshToken, params.get("expires_in"), user));
      toast("Você entrou.");
    }).catch(function () {
      toast("Link expirado. Peça um novo.");
    });
    return true;
  }

  function authErrorMessage(err) {
    var data = (err && err.data) || {};
    var code = data.error_code || data.code || data.error || "";
    var msg = String(data.msg || data.message || data.error_description || "");
    if (!err || !err.status) {
      return "Sem conexão. Tente de novo.";
    }
    if (code === "invalid_credentials" || /invalid login credentials/i.test(msg)) {
      return "Email ou senha errados.";
    }
    if (code === "user_already_exists" || code === "email_exists" ||
        /already (been )?registered|already exists/i.test(msg)) {
      return "Esse email já tem conta. Entre.";
    }
    if (code === "weak_password" || /password.*(short|weak|at least)/i.test(msg)) {
      return "Senha fraca: mínimo 8 caracteres.";
    }
    if (code === "email_not_confirmed" || /not confirmed/i.test(msg)) {
      return "Confirme seu email pra entrar.";
    }
    if (code === "signup_disabled" || /signups? (are )?disabled/i.test(msg)) {
      return "Cadastro desligado no momento.";
    }
    if (/rate limit|too many/i.test(code + " " + msg) || err.status === 429) {
      return "Muitas tentativas. Espere um pouco.";
    }
    if (/invalid.*email|email.*invalid|validation/i.test(code + " " + msg)) {
      return "Email inválido.";
    }
    return "Não deu. Tente de novo.";
  }

  function validEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  var accountBar, authOverlay, linksOverlay, recoveryOverlay;
  var setAuthMode = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function icon(name) {
    var img = document.createElement("img");
    img.className = "icn";
    img.src = "assets/icons/" + name + ".png";
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.decoding = "async";
    return img;
  }
  function btn(cls, iconName, label) {
    var b = el("button", cls);
    b.type = "button";
    if (iconName) b.appendChild(icon(iconName));
    b.appendChild(document.createTextNode(label));
    return b;
  }

  function buildUi() {
    accountBar = el("div", "account-bar");
    accountBar.id = "accountBar";
    var actions = document.getElementById("headerActions");
    var header = document.querySelector("header.top");
    if (actions) actions.appendChild(accountBar);
    else if (header) header.appendChild(accountBar);

    var enviar = document.getElementById("tab-enviar");
    if (enviar) {
      var card = el("div", "send-card account-card");
      var h = el("h3");
      h.appendChild(icon("link"));
      h.classList.add("account-card-title");
      h.appendChild(document.createTextNode("Minha conta"));
      var open = btn("btn", "key", "Minha conta");
      open.id = "myLinksBtn";
      open.addEventListener("click", function () { openAccount(); });
      card.appendChild(h);
      card.appendChild(open);
      var credit = enviar.querySelector(".hint:last-of-type");
      enviar.insertBefore(card, credit || null);
    }

    var collection = document.getElementById("collectionGrid");
    if (collection && collection.parentNode) {
      var invite = el("div", "collection-invite");
      invite.id = "collectionInvite";
      collection.parentNode.insertBefore(invite, collection.nextSibling);
    }
    buildAuthOverlay();
    buildRecoveryOverlay();
    buildAccountOverlay();
    renderAccount();
  }

  function renderAccount() {
    renderCollectionInvite();
    if (!accountBar) return;
    accountBar.textContent = "";
    accountBar.dataset.state = session ? "logged-in" : "logged-out";
    if (!session) {
      var enter = btn("btn account-btn", "key", "Entrar");
      enter.title = "Entrar";
      enter.addEventListener("click", function () { openAuth("login"); });
      accountBar.appendChild(enter);
      return;
    }
    var links = btn("btn account-btn", "user-cute", "Minha conta");
    links.title = "Minha conta";
    links.setAttribute("aria-label", "Abrir minha conta");
    links.addEventListener("click", function () { openAccount(); });
    var out = btn("btn account-btn account-out", null, "Sair");
    out.title = "Sair";
    out.setAttribute("aria-label", "Sair da conta");
    out.addEventListener("click", logout);
    accountBar.appendChild(links);
    accountBar.appendChild(out);
  }

  function showOverlay(ov) {
    var t = document.getElementById("toast");
    if (t) { t.classList.remove("show"); t.textContent = ""; }
    ov.classList.add("show");
  }
  function hideOverlay(ov) {
    ov.classList.remove("show");
    ov.querySelectorAll('input[type="email"],input[type="password"],.auth-pw-input').forEach(function (i) {
      i.value = "";
      if (i.classList.contains("auth-pw-input")) i.type = "password";
    });
    ov.querySelectorAll(".auth-toggle").forEach(function (t) {
      t.textContent = "mostrar";
      t.setAttribute("aria-pressed", "false");
      t.setAttribute("aria-label", "Mostrar senha");
    });
  }
  function openAuth(mode) {
    if (setAuthMode) setAuthMode(mode || "login");
    showOverlay(authOverlay);
    var email = document.getElementById("authEmail");
    if (email) email.focus();
  }

  function setStatus(status, text, kind) {
    status.textContent = text;
    status.classList.toggle("is-success", kind === "success");
    status.classList.toggle("is-info", kind === "info");
  }

  function watchStatus(status) {
    if (!window.MutationObserver) return;
    new MutationObserver(function () {
      if (status.textContent) {
        status.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    }).observe(status, { childList: true, characterData: true, subtree: true });
  }

  function overlayShell(id, label) {
    var ov = el("div", "account-overlay");
    ov.id = id;
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", label);
    var sheet = el("div", "sheet account-sheet");
    ov.appendChild(sheet);
    ov.addEventListener("click", function (e) { if (e.target === ov) hideOverlay(ov); });
    document.body.appendChild(ov);
    return { ov: ov, sheet: sheet };
  }

  function passwordField(id, labelText, autocomplete) {
    var wrap = el("div", "auth-password");
    var label = el("label", "field", labelText);
    label.htmlFor = id;
    var box = el("div", "auth-password-box");
    var input = document.createElement("input");
    input.type = "password";
    input.className = "auth-pw-input";
    input.id = id;
    input.autocomplete = autocomplete;
    input.placeholder = labelText.toLowerCase();
    var toggle = el("button", "auth-toggle", "mostrar");
    toggle.type = "button";
    toggle.setAttribute("aria-pressed", "false");
    toggle.setAttribute("aria-label", "Mostrar senha");
    toggle.addEventListener("click", function () {
      var showing = input.type === "text";
      input.type = showing ? "password" : "text";
      toggle.textContent = showing ? "mostrar" : "ocultar";
      toggle.setAttribute("aria-pressed", showing ? "false" : "true");
      toggle.setAttribute("aria-label", showing ? "Mostrar senha" : "Ocultar senha");
      input.focus();
    });
    box.appendChild(input);
    box.appendChild(toggle);
    wrap.appendChild(label);
    wrap.appendChild(box);
    return { wrap: wrap, input: input };
  }

  function buildAuthOverlay() {
    var built = overlayShell("authOverlay", "Entrar no Polenca Letters");
    authOverlay = built.ov;
    var sheet = built.sheet;
    var mode = "login";

    var h = el("h2");
    h.appendChild(icon("key"));
    h.appendChild(document.createTextNode("Conta"));
    sheet.appendChild(h);

    var tabs = el("div", "auth-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Entrar ou criar conta");
    var tabLogin = el("button", "auth-tab", "Entrar");
    var tabSignup = el("button", "auth-tab", "Criar conta");
    [tabLogin, tabSignup].forEach(function (tab) {
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tabs.appendChild(tab);
    });
    sheet.appendChild(tabs);

    var form = document.createElement("form");
    form.className = "auth-form";
    form.noValidate = true;

    var emailLabel = el("label", "field", "Email");
    emailLabel.htmlFor = "authEmail";
    var email = document.createElement("input");
    email.type = "email";
    email.id = "authEmail";
    email.placeholder = "seu@email.com";
    email.autocomplete = "email";
    email.inputMode = "email";
    form.appendChild(emailLabel);
    form.appendChild(email);

    var pw = passwordField("authPassword", "Senha", "current-password");
    form.appendChild(pw.wrap);
    var pwHint = el("p", "hint auth-pw-hint",
      "Mínimo 8 caracteres.");
    pwHint.id = "authPasswordHint";
    form.appendChild(pwHint);

    var status = el("p", "hint account-status");
    status.id = "authStatus";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    var row = el("div", "row");
    var submit = btn("btn primary", "key", "Entrar");
    submit.type = "submit";
    submit.id = "authSubmitBtn";
    var close = btn("btn", "close-red", "Agora não");
    close.addEventListener("click", function () { hideOverlay(authOverlay); });
    row.appendChild(submit);
    row.appendChild(close);
    form.appendChild(status);
    form.appendChild(row);
    watchStatus(status);
    sheet.appendChild(form);

    var alt = el("div", "auth-alt");
    var forgot = el("button", "auth-link", "Esqueci minha senha");
    forgot.type = "button";
    forgot.id = "forgotPasswordBtn";
    var magic = el("button", "auth-link", "Entrar por link no email");
    magic.type = "button";
    magic.id = "magicLinkBtn";
    alt.appendChild(forgot);
    alt.appendChild(magic);
    sheet.appendChild(alt);

    function setMode(next) {
      mode = next === "signup" ? "signup" : "login";
      tabLogin.classList.toggle("active", mode === "login");
      tabSignup.classList.toggle("active", mode === "signup");
      tabLogin.setAttribute("aria-selected", mode === "login" ? "true" : "false");
      tabSignup.setAttribute("aria-selected", mode === "signup" ? "true" : "false");
      pw.input.autocomplete = mode === "signup" ? "new-password" : "current-password";
      pwHint.style.display = mode === "signup" ? "" : "none";
      forgot.style.display = mode === "login" ? "" : "none";
      magic.style.display = mode === "login" ? "" : "none";
      alt.style.display = mode === "login" ? "" : "none";
      submit.textContent = "";
      submit.appendChild(icon("key"));
      submit.appendChild(document.createTextNode(
        mode === "signup" ? "Criar conta" : "Entrar"));
      setStatus(status, "");
    }
    setAuthMode = setMode;
    tabLogin.addEventListener("click", function () { setMode("login"); });
    tabSignup.addEventListener("click", function () { setMode("signup"); });
    setMode("login");

    function readCredentials() {
      var addr = email.value.trim();
      if (!validEmail(addr)) {
        setStatus(status, "Email inválido.");
        email.focus();
        return null;
      }
      return addr;
    }

    function finishLogin(data, welcome) {
      pw.input.value = "";
      saveSession(sessionFromTokens(
        data.access_token, data.refresh_token, data.expires_in, data.user));
      hideOverlay(authOverlay);
      toast(welcome);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var addr = readCredentials();
      if (!addr) return;
      var password = pw.input.value;
      if (mode === "signup" && password.length < 8) {
setStatus(status, "Senha: mínimo 8 caracteres.");
        pw.input.focus();
        return;
      }
      if (mode === "login" && !password) {
        setStatus(status, "Digite sua senha.");
        pw.input.focus();
        return;
      }
      submit.disabled = true;
      setStatus(status, mode === "signup"
        ? "Criando sua conta…" : "Entrando…", "info");
      var request = mode === "signup"
        ? authFetch("/auth/v1/signup?redirect_to=" +
            encodeURIComponent(location.origin + location.pathname),
            { body: { email: addr, password: password } })
        : authFetch("/auth/v1/token?grant_type=password",
            { body: { email: addr, password: password } });
      request.then(function (data) {
        if (data && data.access_token && data.user) {
          finishLogin(data, mode === "signup"
            ? "Conta criada!"
            : "Você entrou.");
          return;
        }
        // identities vazio = email que já tinha conta
        pw.input.value = "";
        var identities = data && data.user && data.user.identities;
        if (mode === "signup" && Array.isArray(identities) && !identities.length) {
          setMode("login");
setStatus(status, "Esse email já tem conta. Entre.");
          return;
        }
setStatus(status, "Confirme pelo email: " + addr, "success");
      }).catch(function (err) {
        setStatus(status, authErrorMessage(err));
      }).then(function () { submit.disabled = false; });
    });

    forgot.addEventListener("click", function () {
      var addr = readCredentials();
      if (!addr) return;
      forgot.disabled = true;
      setStatus(status, "Enviando…", "info");
      authFetch("/auth/v1/recover?redirect_to=" +
          encodeURIComponent(location.origin + location.pathname),
          { body: { email: addr } })
        .catch(function () { })
        .then(function () {
          forgot.disabled = false;
setStatus(status, "Se tiver conta, o link de senha foi enviado.", "success");
        });
    });

    magic.addEventListener("click", function () {
      var addr = readCredentials();
      if (!addr) return;
      magic.disabled = true;
      setStatus(status, "Enviando…", "info");
      authFetch("/auth/v1/otp?redirect_to=" +
          encodeURIComponent(location.origin + location.pathname),
          { body: { email: addr, create_user: false } })
        .catch(function () { })
        .then(function () {
          magic.disabled = false;
setStatus(status, "Se tiver conta, o link de entrada foi enviado.", "success");
        });
    });
  }

  function buildRecoveryOverlay() {
    var built = overlayShell("recoveryOverlay", "Criar uma senha nova");
    recoveryOverlay = built.ov;
    var sheet = built.sheet;

    var h = el("h2");
    h.appendChild(icon("key"));
    h.appendChild(document.createTextNode("Senha nova"));
    sheet.appendChild(h);

    var form = document.createElement("form");
    form.className = "auth-form";
    form.noValidate = true;
    var pw = passwordField("recoveryPassword", "Nova senha", "new-password");
    var pw2 = passwordField("recoveryPassword2", "Repita a senha", "new-password");
    form.appendChild(pw.wrap);
    form.appendChild(el("p", "hint auth-pw-hint",
      "Mínimo 8 caracteres."));
    form.appendChild(pw2.wrap);

    var status = el("p", "hint account-status");
    status.id = "recoveryStatus";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    var row = el("div", "row");
    var submit = btn("btn primary", "key", "Salvar");
    submit.type = "submit";
    submit.id = "recoverySubmitBtn";
    var cancel = btn("btn", "close-red", "Agora não");
    cancel.addEventListener("click", function () {
      recoverySession = null;
      pw.input.value = "";
      pw2.input.value = "";
      hideOverlay(recoveryOverlay);
    });
    row.appendChild(submit);
    row.appendChild(cancel);
    form.appendChild(status);
    form.appendChild(row);
    watchStatus(status);
    sheet.appendChild(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!recoverySession) {
setStatus(status, "Link expirado. Peça um novo.");
        return;
      }
      var password = pw.input.value;
      if (password.length < 8) {
        setStatus(status, "Senha: mínimo 8 caracteres.");
        pw.input.focus();
        return;
      }
      if (password !== pw2.input.value) {
        setStatus(status, "As senhas não batem.");
        pw2.input.focus();
        return;
      }
      submit.disabled = true;
      setStatus(status, "Salvando…", "info");
      var tokens = recoverySession;
      authFetch("/auth/v1/user", {
        method: "PUT", bearer: tokens.access_token, body: { password: password }
      }).then(function (user) {
        pw.input.value = "";
        pw2.input.value = "";
        recoverySession = null;
        saveSession(sessionFromTokens(
          tokens.access_token, tokens.refresh_token, tokens.expires_in, user));
        hideOverlay(recoveryOverlay);
        toast("Senha trocada!");
      }).catch(function (err) {
        setStatus(status, err && (err.status === 401 || err.status === 403)
          ? "Link expirado. Peça um novo."
          : authErrorMessage(err));
      }).then(function () { submit.disabled = false; });
    });
  }

  function buildAccountOverlay() {
    var built = overlayShell("linksOverlay", "Minha conta no Polenca Letters");
    linksOverlay = built.ov;
    var sheet = built.sheet;
    sheet.classList.add("account-main-sheet");
    var head = el("div", "account-head");
    var titles = el("div", "account-head-titles");
    var h = el("h2");
    h.appendChild(icon("user-cute"));
    h.appendChild(document.createTextNode("Minha conta"));
    titles.appendChild(h);
    var email = el("p", "account-head-email");
    email.id = "accountHeadEmail";
    titles.appendChild(email);
    head.appendChild(titles);
    var close = el("button", "account-close");
    close.type = "button";
    close.setAttribute("aria-label", "Fechar");
    close.title = "Fechar";
    close.appendChild(icon("close-red"));
    close.addEventListener("click", function () { hideOverlay(linksOverlay); });
    head.appendChild(close);
    sheet.appendChild(head);
    var body = el("div", "links-body account-body");
    body.id = "linksBody";
    sheet.appendChild(body);
  }

  function sectionTitle(iconName, text) {
    var h = el("h3", "section-title account-section");
    h.appendChild(icon(iconName));
    h.appendChild(document.createTextNode(text));
    return h;
  }

  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function localLinks() {
    try { return JSON.parse(localStorage.getItem(LOCAL_LINKS_KEY) || "{}") || {}; }
    catch (e) { return {}; }
  }

  function accountCall(payload) {
    return ensureFreshToken().then(function (token) {
      if (!token) throw new Error("no session");
      return authFetch("/functions/v1/account", { bearer: token, body: payload });
    });
  }

  function renderCollectionInvite() {
    var invite = document.getElementById("collectionInvite");
    if (!invite) return;
    invite.textContent = "";
    if (session) return;
    var p = el("p", "hint", "Selos colecionáveis: só com conta.");
    var enter = btn("btn", "key", "Criar conta");
    enter.addEventListener("click", function () { openAuth("signup"); });
    invite.appendChild(p);
    invite.appendChild(enter);
  }

  function hashOf(obj) {
    var str = JSON.stringify(obj), h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return str.length + ":" + (h >>> 0).toString(36);
  }

  function loadAccount() {
    if (!session || isRecipient) return Promise.resolve(null);
    return accountCall({ action: "get" }).then(function (data) {
      accountData = data;
      applyAccountData(data);
      return data;
    }).catch(function () {
syncNote = "Sem sincronizar agora.";
      return null;
    });
  }

  function applyAccountData(data) {
    if (!data || !window.PolencaEditor || !session) return;
    // outra conta no mesmo aparelho: nada da anterior vaza pra nova
    var previousOwner = null;
    try { previousOwner = localStorage.getItem(DRAFT_OWNER_KEY); } catch (e) {}
    if (previousOwner && previousOwner !== session.user.id) {
      window.PolencaEditor.resetLocalData();
      clearTimeout(draftTimer); clearTimeout(stampsTimer);
      lastDraftSentHash = hashOf(window.PolencaEditor.getState());
      lastStampsSentHash = hashOf(window.PolencaEditor.getStamps());
    }
    try { localStorage.setItem(DRAFT_OWNER_KEY, session.user.id); } catch (e) {}
    if (data.profile && data.profile.senderName) {
      window.PolencaEditor.setSignatureIfDefault(data.profile.senderName);
    }
    var local = window.PolencaEditor.getStamps();
    var serverCount = (data.profile && data.profile.stampCount) || 0;
    var serverCounted = (data.profile && data.profile.stampCounted) || [];
    window.PolencaEditor.setStamps(serverCount, serverCounted);
    var merged = window.PolencaEditor.getStamps();
    if (merged.count > serverCount ||
        merged.counted.length > serverCounted.length) {
      pushStamps(merged);
    }
    if (data.draft && data.draft.state) {
      var cloudAt = Date.parse(data.draft.clientUpdatedAt) || 0;
      var localAt = Date.parse(localStorage.getItem("polenca-draft-updated-at") || "") || 0;
      var current = window.PolencaEditor.getState();
      if (cloudAt > localAt && hashOf(current) !== hashOf(data.draft.state)) {
        try {
          localStorage.setItem("polenca-draft-backup-before-cloud", JSON.stringify({
            savedAt: new Date().toISOString(), state: current
          }));
        } catch (e) {}
        if (window.PolencaEditor.applyState(data.draft.state)) {
          try {
            localStorage.setItem("polenca-draft-updated-at",
              new Date(cloudAt).toISOString());
          } catch (e) {}
          lastDraftSentHash = hashOf(window.PolencaEditor.getState());
          syncNote = "Rascunho restaurado.";
          toast("Rascunho restaurado.");
        }
      } else if (localAt > cloudAt) {
        scheduleDraftPush();
      }
    } else {
      scheduleDraftPush();
    }
    if (!syncNote) syncNote = "Sincronizado.";
  }

  function scheduleDraftPush() {
    if (!session) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(pushDraft, 2500);
  }

  function pushDraft() {
    if (!session || !window.PolencaEditor) return;
    var state = window.PolencaEditor.getState();
    var hash = hashOf(state);
    if (hash === lastDraftSentHash) return;
    var clientUpdatedAt =
      localStorage.getItem("polenca-draft-updated-at") || new Date().toISOString();
    accountCall({
      action: "save-draft", state: state, clientUpdatedAt: clientUpdatedAt
    }).then(function (res) {
      if (res && res.saved) {
        lastDraftSentHash = hash;
        syncNote = "Sincronizado.";
      } else if (res && res.draft) {
        try {
          localStorage.setItem("polenca-draft-backup-before-cloud", JSON.stringify({
            savedAt: new Date().toISOString(), state: state
          }));
        } catch (e) {}
        if (window.PolencaEditor.applyState(res.draft.state)) {
          lastDraftSentHash = hashOf(window.PolencaEditor.getState());
          syncNote = "Rascunho atualizado.";
          toast("Rascunho atualizado.");
        }
      }
    }).catch(function () {
syncNote = "Sem sincronizar agora.";
    });
  }

  function pushStamps(stamps) {
    if (!session) return;
    stamps = stamps || (window.PolencaEditor && window.PolencaEditor.getStamps());
    if (!stamps) return;
    var hash = hashOf(stamps);
    if (hash === lastStampsSentHash) return;
    accountCall({
      action: "save-stamps", count: stamps.count, counted: stamps.counted
    }).then(function (res) {
      lastStampsSentHash = hash;
      if (res && window.PolencaEditor) {
        window.PolencaEditor.setStamps(res.stampCount, res.stampCounted);
      }
    }).catch(function () { });
  }

  function openAccount() {
    if (!session) { openAuth("login"); return; }
    showOverlay(linksOverlay);
    var headEmail = document.getElementById("accountHeadEmail");
    if (headEmail) headEmail.textContent = session ? (session.user.email || "") : "";
    var body = document.getElementById("linksBody");
    body.textContent = "";
    if (!session) {
      var enter = btn("btn primary", "key", "Entrar");
      enter.addEventListener("click", function () {
        hideOverlay(linksOverlay);
        openAuth("login");
      });
      body.appendChild(enter);
      return;
    }
    body.appendChild(el("p", "hint", "Carregando…"));
    Promise.all([
      loadAccount(),
      ensureFreshToken().then(function (token) {
        if (!token) throw new Error("no session");
        return authFetch("/functions/v1/share-list", { bearer: token, body: {} });
      })
    ]).then(function (results) {
      renderAccountBody(body, results[1] && results[1].links || []);
    }).catch(function (err) {
      body.textContent = "";
      if (err && err.status === 401) {
        saveSession(null);
        body.appendChild(el("p", null, "Sessão expirada. Entre de novo."));
      } else {
        body.appendChild(el("p", null, "Não deu pra carregar. Tente de novo."));
      }
    });
  }

  function renderAccountBody(body, links) {
    body.textContent = "";
    var data = accountData || { profile: {}, schedules: [] };

    var nameLabel = el("label", "field account-sig-label", "Assinatura padrão");
    nameLabel.htmlFor = "profileSenderName";
    body.appendChild(nameLabel);
    var sigRow = el("div", "account-sig-row");
    var nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.id = "profileSenderName";
    nameInput.maxLength = 40;
    nameInput.placeholder = "Com carinho";
    nameInput.value = (data.profile && data.profile.senderName) || "";
    var saveName = btn("btn", "signature", "Salvar");
    saveName.id = "saveProfileBtn";
    saveName.addEventListener("click", function () {
      saveName.disabled = true;
      accountCall({ action: "save-profile", senderName: nameInput.value.trim() })
        .then(function () {
          if (accountData && accountData.profile) {
            accountData.profile.senderName = nameInput.value.trim();
          }
          if (window.PolencaEditor) {
            window.PolencaEditor.setSignatureIfDefault(nameInput.value.trim());
          }
          toast("Salvo.");
        })
        .catch(function () { toast("Não deu pra salvar agora."); })
        .then(function () { saveName.disabled = false; });
    });
    sigRow.appendChild(nameInput);
    sigRow.appendChild(saveName);
    body.appendChild(sigRow);

    var stamps = window.PolencaEditor ? window.PolencaEditor.getStamps()
      : { count: 0 };
    var statusLine = el("p", "account-status-line");
    statusLine.appendChild(icon("sticky-notes"));
    statusLine.appendChild(document.createTextNode(
      (syncNote || "Sincronizado.") + " Envios: " + stamps.count + "."));
    body.appendChild(statusLine);

    body.appendChild(sectionTitle("inbox", "Cartinhas guardadas"));
    var savedBox = el("div", "account-saved");
    savedBox.appendChild(el("p", "hint", "Carregando…"));
    body.appendChild(savedBox);
    renderSaved(savedBox);

    body.appendChild(sectionTitle("link", "Meus links"));
    var linksBox = el("div", "account-links");
    body.appendChild(linksBox);
    renderLinks(linksBox, links);

    var outRow = el("div", "account-logout-row");
    var out = el("button", "auth-link account-logout", "Sair da conta");
    out.type = "button";
    out.addEventListener("click", logout);
    outRow.appendChild(out);
    body.appendChild(outRow);
  }

  function renderLimited(box, items, renderItem) {
    var LIMIT = 5, shown = Math.min(LIMIT, items.length);
    var list = el("ul", "links-list");
    box.appendChild(list);
    function draw() {
      list.textContent = "";
      items.slice(0, shown).forEach(function (item) {
        list.appendChild(renderItem(item));
      });
      if (more) more.style.display = shown < items.length ? "" : "none";
      if (more) more.textContent = "Ver mais (" + (items.length - shown) + ")";
    }
    var more = null;
    if (items.length > LIMIT) {
      more = el("button", "account-more");
      more.type = "button";
      more.addEventListener("click", function () {
        shown = Math.min(shown + LIMIT, items.length);
        draw();
      });
      box.appendChild(more);
    }
    draw();
    return list;
  }

  function renderFold(box, label, items, renderItem) {
    if (!items.length) return;
    var fold = el("div", "account-fold");
    var toggle = el("button", "account-fold-toggle", label + " (" + items.length + ")");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    var inner = el("div", "account-fold-body");
    inner.hidden = true;
    toggle.addEventListener("click", function () {
      var open = inner.hidden;
      inner.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.classList.toggle("open", open);
    });
    fold.appendChild(toggle);
    fold.appendChild(inner);
    box.appendChild(fold);
    renderLimited(inner, items, renderItem);
  }

  function linkItem(link, local) {
    var item = el("li", "link-item" +
      (link.status === "active" ? "" : " link-item-done"));
    var head = el("div", "link-head");
    head.appendChild(el("strong", "link-to", link.to || "Cartinha"));
    var statusLabel = link.status === "revoked" ? "revogado"
      : link.status === "expired" ? "expirado" : "ativo";
    head.appendChild(el("span", "link-status link-status-" + link.status, statusLabel));
    item.appendChild(head);

    var meta = [];
    if (link.createdAt) meta.push(fmtDate(link.createdAt));
    meta.push(link.expiresAt ? "expira " + fmtDate(link.expiresAt) : "sem expiração");
    meta.push(link.accessCount === 1 ? "aberto 1 vez"
      : "aberto " + (link.accessCount || 0) + " vezes");
    if (link.lastAccessedAt) meta.push("última " + fmtDate(link.lastAccessedAt));

    var metaRow = el("div", "link-meta-row");
    metaRow.appendChild(el("p", "link-meta", meta.join(" · ")));
    var actions = el("div", "link-actions");
    var mine = local[link.id];
    if (mine && mine.url && link.status === "active") {
      var copy = btn("btn", "link", "Copiar");
      copy.setAttribute("aria-label", "Copiar link");
      copy.addEventListener("click", function () {
        var done = function () { toast("Link copiado."); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(mine.url).then(done, function () {
            toast("Não deu pra copiar.");
          });
        } else toast("Não deu pra copiar.");
      });
      actions.appendChild(copy);
    } else if (link.status === "active") {
      actions.appendChild(el("span", "hint link-nocopy", "Outro aparelho: só revogar."));
    }
    if (link.status === "active") {
      var revoke = btn("btn link-revoke", "close-red", "Revogar");
      revoke.addEventListener("click", function () {
        if (revoke.dataset.confirm !== "1") {
          revoke.dataset.confirm = "1";
          revoke.textContent = "Confirmar?";
          setTimeout(function () {
            revoke.dataset.confirm = "";
            revoke.textContent = "";
            revoke.appendChild(icon("close-red"));
            revoke.appendChild(document.createTextNode("Revogar"));
          }, 4000);
          return;
        }
        revoke.disabled = true;
        ensureFreshToken().then(function (token) {
          if (!token) throw new Error("no session");
          return authFetch("/functions/v1/share-revoke", {
            bearer: token, body: { id: link.id }
          });
        }).then(function () {
          toast("Link revogado.");
          openAccount();
        }).catch(function () {
          revoke.disabled = false;
          toast("Não deu pra revogar.");
        });
      });
      actions.appendChild(revoke);
    }
    if (actions.childNodes.length) metaRow.appendChild(actions);
    item.appendChild(metaRow);
    return item;
  }

  function renderSaved(box) {
    accountCall({ action: "list-saved" }).then(function (data) {
      var items = (data && (data.letters || data.saved)) || [];
      box.textContent = "";
      if (!items.length) {
        box.appendChild(el("p", "hint", "Nenhuma ainda. Quando receber uma cartinha, toque em Guardar."));
        return;
      }
      var list = el("div", "saved-list");
      items.forEach(function (it) {
        var row = el("div", "saved-item");
        var who = el("span", "saved-who", it.sender ? "De " + it.sender : "Cartinha");
        var when = el("span", "saved-when", fmtDate(it.createdAt));
        var open = btn("btn", "envelope-cute", "Abrir");
        open.addEventListener("click", function () {
          open.disabled = true;
          accountCall({ action: "get-saved", id: it.id }).then(function (res) {
            if (res && res.payload && window.PolencaEditor &&
                window.PolencaEditor.applyState(res.payload)) {
              hideOverlay(linksOverlay);
              toast("Cartinha aberta.");
            } else toast("Não deu pra abrir.");
          }).catch(function () { toast("Não deu pra abrir."); })
            .then(function () { open.disabled = false; });
        });
        var del = btn("btn", "trash-doodle", "Apagar");
        del.addEventListener("click", function () {
          if (del.dataset.confirm !== "1") {
            del.dataset.confirm = "1";
            del.textContent = "Confirmar?";
            setTimeout(function () { del.dataset.confirm = ""; del.textContent = "Apagar"; }, 4000);
            return;
          }
          del.disabled = true;
          accountCall({ action: "delete-saved", id: it.id }).then(function () {
            row.remove();
            toast("Apagada.");
          }).catch(function () { del.disabled = false; toast("Não deu pra apagar."); });
        });
        row.appendChild(who); row.appendChild(when);
        row.appendChild(open); row.appendChild(del);
        list.appendChild(row);
      });
      box.appendChild(list);
    }).catch(function () {
      box.textContent = "";
      box.appendChild(el("p", "hint", "Não deu pra carregar as guardadas."));
    });
  }

  function renderLinks(body, links) {
    if (!links.length) {
      body.appendChild(el("p", "hint", "Nenhum link ainda."));
      return;
    }
    var local = localLinks();
    var byNewest = function (a, b) {
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    };
    var active = links.filter(function (l) { return l.status === "active"; }).sort(byNewest);
    var ended = links.filter(function (l) { return l.status !== "active"; }).sort(byNewest);
    if (active.length) {
      renderLimited(body, active, function (l) { return linkItem(l, local); });
    } else {
      body.appendChild(el("p", "hint", "Nenhum link ativo."));
    }
    renderFold(body, "Encerrados", ended, function (l) { return linkItem(l, local); });
  }

  function logout() {
    var token = session && session.access_token;
    if (window.PolencaEditor) window.PolencaEditor.resetLocalData();
    try {
      localStorage.removeItem(LOCAL_LINKS_KEY);
      localStorage.removeItem(DRAFT_OWNER_KEY);
    } catch (e) {}
    clearTimeout(draftTimer); clearTimeout(stampsTimer);
    lastDraftSentHash = ""; lastStampsSentHash = "";
    saveSession(null);
    hideOverlay(linksOverlay);
    toast("Você saiu.");
    if (token) {
      authFetch("/auth/v1/logout", { bearer: token }).catch(function () {});
    }
  }

  session = loadSession();
  syncPublicApi();
  buildUi();
  handleAuthReturn();
  if (session) {
    scheduleRefresh();
    if (session.expires_at <= nowSec() + 30) refreshSession();
    else loadAccount();
  }
  if (!isRecipient) window.addEventListener("polenca:draft-changed", scheduleDraftPush);
  window.addEventListener("polenca:stamps-changed", function () {
    clearTimeout(stampsTimer);
    stampsTimer = setTimeout(function () { pushStamps(); }, 800);
  });
  window.addEventListener("polenca:login-request", function () {
    if (!session) openAuth("signup");
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && session && session.expires_at <= nowSec() + 60) {
      refreshSession();
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { hideOverlay(authOverlay); hideOverlay(linksOverlay); hideOverlay(recoveryOverlay); }
  });
})();
