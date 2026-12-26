/* Versão de Windows: faz o papel da ponte Java, falando com divine_app.py neste PC */
if (!window.Android && location.protocol === "http:") {
  let token = location.hash.slice(1);
  if (token) { sessionStorage.setItem("t", token); history.replaceState(null, "", location.pathname); }
  else token = sessionStorage.getItem("t") || "";
  const live = new Map();
  const post = (path, body, signal) => fetch(path, { method: "POST", signal, headers: { "X-Divine-Token": token }, body: JSON.stringify(body) });
  const call = async (id, path, body) => {
    const ac = new AbortController();
    live.set(id, ac);
    let status = 0, text = "";
    try { const r = await post(path, body, ac.signal); status = +r.headers.get("X-Status") || (r.ok ? 200 : 0); text = await r.text(); if (!r.ok) status = 0; }
    catch (e) { status = 0; text = ac.signal.aborted ? "cancelado" : "o programa da Divine AI foi fechado"; }
    live.delete(id);
    window.onNative(id, status, text);
  };
  window.Android = {
    local: true,
    http: (id, method, url, headers, body) => call(id, "/b/http", { method, url, headers: JSON.parse(headers), body }),
    pc: (id, host, code, body) => call(id, "/b/tool", JSON.parse(body)),
    cancel: (id) => { live.get(id)?.abort(); post("/b/cancel", {}).catch(() => {}); },
    copy: (t) => navigator.clipboard.writeText(t).catch(() => {}),
    keepScreenOn: () => {},
    showWindow: () => { post("/b/show", {}).catch(() => {}); },
  };
}
