/* Divine AI - interface */
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const P = window.DIVINE_PROVIDERS, R = window.DIVINE_ROUTES, Icons = window.DivineIcons, A = window.DivineAgent;
  const ALL = P.flatMap((p) => p.models.map((m) => ({ ...m, provider: p })));
  const find = (id) => ALL.find((m) => m.id === id) || ALL[0];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem("divine." + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("divine." + k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const cfg = Object.assign({ keys: {}, baseUp: "", baseModels: {}, host: "", code: "", pcOn: false, auto: false }, store.get("cfg", {}));
  const LOCAL = !!window.Android.local; // versão de Windows: controla o próprio PC
  if (LOCAL) { cfg.pcOn = true; $("#pcRemote").hidden = true; }
  const saveCfg = () => store.set("cfg", cfg);
  const st = { model: find(store.get("model", "divine-1.0")), chats: store.get("chats", []), id: null, tab: "all", ctl: null, pcInfo: null };
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>', STOP = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

  /* ---------- rotas ---------- */
  const firstUp = () => Object.keys(A.UP).find((u) => cfg.keys[u]);
  const baseUp = () => (cfg.keys[cfg.baseUp] ? cfg.baseUp : firstUp());
  function route(m) {
    if (m.provider.id === "divine") {
      const up = baseUp();
      return up && { up, key: cfg.keys[up], model: cfg.baseModels[up] || A.UP[up].def, divine: true };
    }
    const r = R[m.id] || {}, own = m.provider.id;
    if (r.direct && cfg.keys[own]) return { up: own, key: cfg.keys[own], model: r.direct };
    if (r.openrouter && cfg.keys.openrouter) return { up: "openrouter", key: cfg.keys.openrouter, model: r.openrouter };
    return null;
  }

  /* ---------- visual ---------- */
  function logos() {
    const photo = store.get("photo", "");
    $$("[data-logo]").forEach((e) => { e.innerHTML = photo ? `<img class="photo" src="${esc(photo)}" alt="">` : Icons.get("divine"); });
    $(".hero-logo").classList.add("has-photo");
  }
  const nameOf = (m) => (m.provider.id === "divine" ? '<span class="divine-glow">Divine AI</span> <span class="ver">1.0</span>' : esc(m.name));
  const badge = (m) => `<span class="mbadge sm ${m.provider.id === "divine" ? "is-divine" : ""}"><span class="mbadge-icon">${Icons.get(m.provider.icon)}</span><span>${nameOf(m)}</span></span>`;
  function renderModel() {
    const m = st.model;
    $("#pillIcon").innerHTML = Icons.get(m.provider.icon);
    $("#pillName").innerHTML = nameOf(m);
    $("#modelPill").classList.toggle("is-divine", m.provider.id === "divine");
    $("#composerModel").innerHTML = badge(m);
    document.body.dataset.provider = m.provider.id;
  }
  function renderPc() {
    $("#pcChip").className = "pc-chip" + (cfg.pcOn ? " on" : "") + (cfg.auto ? " auto" : "");
    $("#pcChip").lastChild.textContent = cfg.pcOn ? (cfg.auto ? "Acesso total" : LOCAL ? "Este PC" : "PC ligado") : "Conectar PC";
    $("#input").placeholder = cfg.pcOn ? "Peça algo no seu PC..." : "Pergunte qualquer coisa...";
    $("#lead").textContent = !firstUp() ? "Coloque sua chave de IA nas Configurações para começar." : cfg.pcOn ? "Conectada ao seu PC. O que eu faço?" : "Converse à vontade ou conecte seu PC.";
    const sg = cfg.pcOn
      ? [["Olhar a tela", "Tire um print da tela e me diga o que está aberto."], ["Liberar espaço", "Veja quais pastas ocupam mais espaço no meu PC. Não apague nada."], ["Organizar", "Veja minha pasta Downloads e sugira como organizar."], ["Programar", "Crie uma página HTML simples na Área de Trabalho e abra no navegador."]]
      : [["Explicar", "Explique computação quântica como se eu tivesse 12 anos."], ["Programar", "Escreva uma função em JavaScript que valide CPF."], ["Planejar", "Crie um plano de estudos de 30 dias para aprender inglês."]];
    $("#suggestions").innerHTML = sg.map(([t, p]) => `<button><span class="sg-title">${t}</span><span class="sg-text">${p}</span></button>`).join("");
    $$("#suggestions button").forEach((b, i) => { b.onclick = () => send(sg[i][1]); });
  }
  function renderBusy() { const b = $("#send"); b.innerHTML = st.ctl ? STOP : ARROW; b.classList.toggle("stop", !!st.ctl); b.setAttribute("aria-label", st.ctl ? "Parar" : "Enviar"); }

  function markdown(src) {
    const blocks = [], hold = (h) => `\u0000${blocks.push(h) - 1}\u0000`;
    let s = src.replace(/\u0000/g, "").replace(/```([^\n]*)\n([\s\S]*?)(```|$)/g, (_, l, c) => hold(`<pre><div class="code-head">${esc(l || "código")}</div><code>${esc(c)}</code></pre>`))
      .replace(/`([^`\n]+)`/g, (_, c) => hold(`<code class="inline">${esc(c)}</code>`));
    s = esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" style="color:#c084fc">$1</a>');
    let html = "", list = "";
    const close = () => { if (list) html += `</${list}>`; list = ""; };
    for (const line of s.split("\n")) {
      let m, t;
      if ((m = line.match(/^\s*(?:(\d+)[.)]|[-*])\s+(.*)/))) { t = m[1] ? "ol" : "ul"; if (list !== t) { close(); html += `<${t}${m[1] ? ` start="${m[1]}"` : ""}>`; list = t; } html += `<li>${m[2]}</li>`; }
      else if ((m = line.match(/^#{1,6}\s+(.*)/))) { close(); html += `<p><strong>${m[1]}</strong></p>`; }
      else if (!line.trim()) { if (list !== "ol") close(); }
      else { close(); html += /^\u0000\d+\u0000$/.test(line) ? line : `<p>${line}</p>`; }
    }
    close();
    return html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[i]);
  }
  const bottom = () => { const c = $("#chat"); c.style.scrollBehavior = "auto"; c.scrollTop = c.scrollHeight; };
  let tt;
  function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2200); }

  /* ---------- conversas ---------- */
  const saveChats = () => store.set("chats", st.chats.slice(0, 40).map(({ wire, ...c }) => c));
  function renderHistory() {
    $("#history").innerHTML = st.chats.map((c) => `<li data-id="${c.id}" class="${c.id === st.id ? "active" : ""}"><span class="h-title">${esc(c.title)}</span><button class="h-del" aria-label="Excluir">×</button></li>`).join("") || '<li class="muted">Nenhuma conversa ainda</li>';
    $$("#history li[data-id]").forEach((li) => { li.onclick = (e) => {
      if (st.ctl) return toast("Pare a tarefa atual primeiro");
      if (e.target.closest(".h-del")) { st.chats = st.chats.filter((c) => c.id !== li.dataset.id); if (st.id === li.dataset.id) openChat(null); saveChats(); renderHistory(); }
      else { openChat(li.dataset.id); side(false); }
    }; });
  }
  function openChat(id) {
    st.id = id;
    const c = st.chats.find((x) => x.id === id);
    $("#messages").innerHTML = "";
    $("#welcome").hidden = !!c;
    c?.messages.forEach((m) => { if (m.role === "user") userMsg(m.content); else { const b = aiMsg(find(m.model)); b.innerHTML = markdown(m.content); copyBtn(b, m.content); } });
    renderHistory(); bottom();
  }
  function userMsg(t) { const d = document.createElement("div"); d.className = "msg user"; d.innerHTML = `<div class="bubble">${esc(t)}</div>`; $("#messages").append(d); }
  function aiMsg(m) { const d = document.createElement("div"); d.className = "msg assistant"; d.innerHTML = `<div class="msg-head">${badge(m)}</div><div class="msg-body"></div>`; $("#messages").append(d); return d.lastChild; }
  function copyBtn(b, text) { const d = document.createElement("div"); d.className = "msg-actions"; d.innerHTML = '<button aria-label="Copiar"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>'; d.onclick = () => { window.Android.copy(text); toast("Copiado"); }; b.after(d); }

  /* Cartão de cada ação no PC, com a aprovação */
  function stepCard(body, ctl, tool, args) {
    const d = document.createElement("details");
    d.className = "step";
    d.innerHTML = `<summary><b>${esc(tool.label(args))}</b><small>fazendo...</small></summary>${tool.show ? `<pre>${esc(tool.show(args) ?? "")}</pre>` : ""}`;
    body.insertBefore(d, body.lastChild);
    const label = d.querySelector("small");
    bottom();
    return {
      approve: () => new Promise((res) => {
        d.open = true; label.textContent = "aguardando você"; window.Android.showWindow?.();
        const a = document.createElement("div");
        a.className = "ask"; a.innerHTML = '<button class="btn">Negar</button><button class="btn primary">Permitir</button>';
        const end = (v) => { a.remove(); ctl.deny = null; label.textContent = "fazendo..."; d.open = false; res(v); };
        a.firstChild.onclick = () => end(false); a.lastChild.onclick = () => end(true); ctl.deny = () => end(false);
        d.append(a); bottom();
      }),
      done(r) {
        d.classList.add(r.error ? "err" : "ok");
        label.textContent = r.denied ? "negado" : r.error ? "erro" : "feito";
        if (r.image) { const i = new Image(); i.src = "data:image/jpeg;base64," + r.image; i.alt = "Tela do PC"; d.append(i); d.open = true; }
        else { const p = document.createElement("pre"); p.textContent = r.error || r.text; d.append(p); }
        bottom();
      },
    };
  }

  async function send(text) {
    text = text.trim();
    if (!text || st.ctl) return;
    const model = st.model, rt = route(model);
    if (!rt) { toast(firstUp() ? `${model.name} precisa de outra chave` : "Coloque uma chave de IA primeiro"); $("#input").value = text; return openSettings(); }
    const ctl = (st.ctl = { aborted: false });
    renderBusy(); $("#input").value = ""; grow(); $("#welcome").hidden = true;
    let chat = st.chats.find((c) => c.id === st.id);
    if (!chat) { chat = { id: "c" + Date.now(), title: text.slice(0, 48), messages: [] }; st.chats.unshift(chat); st.id = chat.id; }
    chat.wire ||= chat.messages.slice(-20).map(({ role, content }) => ({ role, content }));
    chat.wire.push({ role: "user", content: text });
    chat.messages.push({ role: "user", content: text });
    userMsg(text); renderHistory(); saveChats();
    const body = aiMsg(model), said = [];
    body.innerHTML = '<div class="typing"><i></i><i></i><i></i></div>';
    bottom(); window.Android.keepScreenOn(true);
    const put = (html, cls) => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; body.insertBefore(d, body.lastChild); bottom(); };
    try {
      const conn = cfg.pcOn ? { host: cfg.host, code: cfg.code } : null;
      if (conn) {
        const i = await A.pc(conn, "info", {}, (id) => { ctl.cancelId = id; });
        if (i.error) throw new Error(i.error + `. ${LOCAL ? "Feche e abra a Divine AI de novo." : "Veja se o Acesso pelo celular está aberto no PC, ou desconecte o PC para só conversar."}`);
        st.pcInfo = i.text;
      }
      if (!ctl.aborted) await A.run({ route: rt, wire: chat.wire, conn, pcInfo: st.pcInfo, auto: () => cfg.auto, ctl, ui: { text: (t) => { said.push(t); put(markdown(t), "say"); }, step: (t, a) => stepCard(body, ctl, t, a) } });
    } catch (e) { if (!ctl.aborted) put(`<p>${esc(e.message)}</p>`, "msg-error"); }
    if (ctl.aborted) put("<p>Interrompido.</p>", "msg-served");
    body.lastChild.remove();
    // Os papéis precisam alternar: uma pergunta sem resposta recebe um marcador.
    if (chat.wire[chat.wire.length - 1].role !== "assistant") chat.wire.push({ role: "assistant", content: "[sem resposta: interrompido ou com erro]" });
    if (said.length) { const all = said.join("\n\n"); chat.messages.push({ role: "assistant", content: all, model: model.id }); copyBtn(body, all); }
    else chat.messages.push({ role: "assistant", content: "[sem resposta]", model: model.id });
    st.ctl = null; saveChats(); renderBusy(); window.Android.keepScreenOn(false); window.Android.showWindow?.(); bottom();
  }
  function stop() { const c = st.ctl; if (!c) return; c.aborted = true; c.deny?.(); A.cancel(c.cancelId); }

  /* ---------- janelas ---------- */
  const side = (on) => $("#sidebar").classList.toggle("open", on);
  function open(id) { const m = $(id); m.hidden = false; requestAnimationFrame(() => m.classList.add("open")); }
  function closeAll() { $$(".modal").forEach((m) => { m.classList.remove("open"); m.hidden = true; }); renderPc(); }
  function openPicker(tab) { st.tab = tab || "all"; $("#modelSearch").value = ""; renderPicker(); open("#modelModal"); }
  function renderPicker() {
    $("#providerTabs").innerHTML = [{ id: "all", name: "Todos" }, ...P].map((t) => `<button class="tab ${st.tab === t.id ? "active" : ""}" data-t="${t.id}">${t.icon ? `<span class="tab-icon">${Icons.get(t.icon)}</span>` : ""}${t.name}</button>`).join("");
    $$("#providerTabs .tab").forEach((b) => { b.onclick = () => { st.tab = b.dataset.t; renderPicker(); }; });
    const q = $("#modelSearch").value.trim().toLowerCase();
    $("#modelList").innerHTML = P.filter((p) => st.tab === "all" || st.tab === p.id).map((p) => {
      const ms = ALL.filter((m) => m.provider === p && (!q || (m.name + p.company + m.desc).toLowerCase().includes(q)));
      return ms.length ? `<div class="group"><div class="group-head"><span class="group-icon">${Icons.get(p.icon)}</span>${p.name}</div><div class="group-grid">${ms.map((m) => `<button class="model-card ${m.id === st.model.id ? "active" : ""}" data-id="${m.id}" style="--pc:${p.color}">${m.id === st.model.id ? `<span class="mc-icon">${Icons.get(p.icon)}</span>` : '<span class="mc-dot"></span>'}<span class="mc-body"><span class="mc-name">${nameOf(m)}</span><span class="mc-desc">${m.provider.id === "divine" ? "O modelo da Divine, com o cérebro que você escolher nas Configurações." : m.desc}</span>${route(m) ? "" : '<span class="mc-tags"><i class="tag nokey">Sem chave</i></span>'}</span></button>`).join("")}</div></div>` : "";
    }).join("") || '<div class="empty">Nenhum modelo encontrado.</div>';
    $$("#modelList .model-card").forEach((c) => { c.onclick = () => { st.model = find(c.dataset.id); store.set("model", st.model.id); renderModel(); closeAll(); }; });
  }

  function openSettings() {
    side(false);
    const field = (u) => `<label class="field"><span>${A.UP[u].name}</span><input type="password" data-k="${u}" value="${esc(cfg.keys[u] || "")}" autocomplete="off" placeholder="Cole a chave"></label>`;
    $("#keys").innerHTML = field("openrouter") + `<details><summary>Usar a chave de um provedor direto</summary>${Object.keys(A.UP).filter((u) => u !== "openrouter").map(field).join("")}</details>`;
    $$("#keys input").forEach((i) => { i.oninput = () => { cfg.keys[i.dataset.k] = i.value.trim(); saveCfg(); fillBase(); }; });
    fillBase(); $("#pcHost").value = cfg.host; $("#pcCode").value = cfg.code; $("#auto").checked = cfg.auto;
    result("#keyResult", ""); result("#pcResult", cfg.pcOn ? "PC conectado" : "", cfg.pcOn ? "good" : "");
    open("#setModal");
  }
  function fillBase() {
    const up = baseUp();
    $("#baseUp").innerHTML = Object.keys(A.UP).filter((u) => cfg.keys[u]).map((u) => `<option value="${u}" ${u === up ? "selected" : ""}>${A.UP[u].name}</option>`).join("") || "<option value=''>Coloque uma chave primeiro</option>";
    $("#baseModel").value = up ? cfg.baseModels[up] || A.UP[up].def : "";
  }
  function result(id, text, cls = "") { $(id).textContent = text; $(id).className = "result " + cls; }

  $("#baseUp").onchange = (e) => { cfg.baseUp = e.target.value; saveCfg(); fillBase(); };
  $("#baseModel").onchange = (e) => { const up = baseUp(); if (up) { cfg.baseModels[up] = e.target.value.trim(); saveCfg(); } };
  $("#testKey").onclick = async () => {
    const up = baseUp();
    if (!up) return result("#keyResult", "Coloque uma chave primeiro.", "bad");
    result("#keyResult", "Testando...");
    try {
      const ids = await A.listModels(up, cfg.keys[up]);
      $("#baseList").innerHTML = ids.map((i) => `<option value="${esc(i)}">`).join("");
      const cur = $("#baseModel").value, ok = ids.includes(cur);
      // O OpenRouter lista os modelos mesmo sem chave válida.
      result("#keyResult", `${ids.length} modelos encontrados. ` + (ok ? `“${cur}” está disponível.` : `“${cur}” não está na lista: apague o campo do modelo e escolha outro.`) + (up === "openrouter" ? " A chave em si só é conferida na primeira mensagem." : ""), ok ? "good" : "bad");
    } catch (e) { result("#keyResult", e.message, "bad"); }
  };
  $("#testPc").onclick = async () => {
    let host = $("#pcHost").value.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!/^[\w.-]+(:\d+)?$/.test(host)) return result("#pcResult", "Endereço inválido. Exemplo: 192.168.0.10:8765", "bad");
    if (!host.includes(":")) host += ":8765";
    cfg.host = host; cfg.code = $("#pcCode").value.trim(); cfg.pcOn = false;
    result("#pcResult", "Conectando...");
    const r = await A.pc(cfg, "info");
    cfg.pcOn = !r.error; saveCfg(); renderPc();
    result("#pcResult", r.error ? r.error : `Conectado a ${JSON.parse(r.text).computador}`, r.error ? "bad" : "good");
  };
  $("#offPc").onclick = () => { cfg.pcOn = false; saveCfg(); renderPc(); result("#pcResult", "Desconectado."); };
  $("#auto").onchange = (e) => { cfg.auto = e.target.checked; saveCfg(); renderPc(); };
  $("#pickPhoto").onclick = () => $("#photo").click();
  $("#clearPhoto").onclick = () => { store.set("photo", ""); logos(); };
  $("#photo").onchange = (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    const url = URL.createObjectURL(f), img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"), n = Math.min(img.width, img.height);
      c.width = c.height = 384;
      c.getContext("2d").drawImage(img, (img.width - n) / 2, (img.height - n) / 2, n, n, 0, 0, 384, 384);
      URL.revokeObjectURL(url);
      toast(store.set("photo", c.toDataURL("image/jpeg", 0.88)) ? "Foto trocada" : "Sem espaço para a foto"); logos();
    };
    img.onerror = () => toast("Não consegui abrir essa imagem");
    img.src = url;
  };

  const input = $("#input");
  function grow() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 200) + "px"; }
  input.oninput = grow;
  if (LOCAL) input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!st.ctl) send(input.value); } };
  $("#composer").onsubmit = (e) => { e.preventDefault(); st.ctl ? stop() : send(input.value); };
  $("#modelPill").onclick = $("#composerModel").onclick = () => openPicker();
  $("#modelSearch").oninput = renderPicker;
  $("#pcChip").onclick = $("#openSettings").onclick = openSettings;
  $("#openSidebar").onclick = () => side(true);
  $("#closeSidebar").onclick = () => side(false);
  $("#newChat").onclick = () => { if (st.ctl) return toast("Pare a tarefa atual primeiro"); openChat(null); side(false); };
  $$("[data-close]").forEach((b) => { b.onclick = closeAll; });
  window.onBack = () => {
    if ($$(".modal").some((m) => !m.hidden)) { closeAll(); return true; }
    if ($("#sidebar").classList.contains("open")) { side(false); return true; }
    return false;
  };
  $("#providersMini").innerHTML = P.map((p) => `<li data-p="${p.id}"><span class="pm-icon">${Icons.get(p.icon)}</span><span class="pm-name">${p.name}</span><span class="pm-count">${p.models.length}</span></li>`).join("");
  $$("#providersMini li").forEach((l) => { l.onclick = () => { side(false); openPicker(l.dataset.p); }; });
  logos(); renderModel(); renderPc(); renderHistory(); renderBusy();
})();
