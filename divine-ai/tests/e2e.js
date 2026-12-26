// Teste ponta a ponta: tela do app + Net.java real + agente real (Xvfb) + IA simulada.
// Uso: LC_ALL=C.UTF-8 xvfb-run -s "-screen 0 1920x1080x24" node tests/e2e.js pasta_das_capturas
const { chromium } = require("playwright"), { execFile, execFileSync, spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path"), assert = require("assert");
const ROOT = path.join(__dirname, ".."), OUT = process.argv[2], T = fs.mkdtempSync(path.join(os.tmpdir(), "dv-"));
const HOST = "127.0.0.1:8799", env = { ...process.env, DIVINE_PORT: "8799", DIVINE_CONFIG: T + "/cfg.json", HOME: T };
execFileSync("javac", ["-d", T, ROOT + "/app/java/com/divine/ai/Net.java", ROOT + "/tests/PcCall.java"], { stdio: "pipe" });
const agent = spawn("python3", ["-B", ROOT + "/pc/divine_pc.py"], { env }); let log = ""; agent.stdout.on("data", (d) => (log += d)); agent.stderr.on("data", (d) => (log += d));
const pc = (h, c, b) => new Promise((r) => execFile("java", ["-Dstdout.encoding=UTF-8", "-cp", T, "PcCall", h, c, b], { maxBuffer: 5e7 }, (e, o) => { const i = o.indexOf("\n"); r([+o.slice(0, i), o.slice(i + 1)]); }));
const sleep = (n) => new Promise((r) => setTimeout(r, n));
const tc = (id, name, args) => ({ id, type: "function", function: { name, arguments: JSON.stringify(args) } });
let script = [], reqs = [];
(async () => {
  for (let i = 0; i < 50 && !log.includes("Código"); i++) await sleep(100);
  const code = log.match(/Código:\s+(\S+)/)[1], call = async (name, args = {}) => JSON.parse((await pc(HOST, code, JSON.stringify({ name, args })))[1]);
  // agente direto
  assert.match((await pc(HOST, "AAAA-BBBB-CCCC-DDDD", '{"name":"info"}'))[1], /errado/);
  assert.strictEqual((await fetch(`http://${HOST}/tool`, { method: "POST", body: '{"name":"info"}' })).status, 401);
  assert.match((await call("run_command", { command: "echo olá; exit 3" })).text, /olá\n\n\[código de saída: 3\]/);
  const t0 = Date.now(); assert.match((await call("run_command", { command: "sleep 30", timeout_seconds: 1 })).text, /parado/); assert(Date.now() - t0 < 6000);
  const t1 = Date.now(); await call("run_command", { command: "sleep 20 & echo x" }); assert(Date.now() - t1 < 5000);
  assert((await call("nao_existe")).error); assert((await call("read_file", {})).error); assert((await call("press_keys", { keys: "ctrl+banana" })).error);
  await call("write_file", { path: "~/d/a.txt", content: "ação 1" }); await call("write_file", { path: "~/d/a.txt", content: "+2", append: true });
  assert.strictEqual((await call("read_file", { path: "~/d/a.txt" })).text, "ação 1+2");
  assert.match((await call("list_dir", { path: "~/d" })).text, /a\.txt/);
  // clique com a escala da captura (1920 -> 1280)
  const shot = await call("screenshot"); assert.match(shot.text, /1280x720/);
  assert(!(await call("click", { x: 640, y: 360 })).error); assert.match(execFileSync("xdotool", ["getmouselocation"]).toString(), /x:960 y:540/);
  const xt = spawn("xterm", ["-geometry", "80x24+100+100"], { env }); await sleep(1500);
  await call("click", { x: 200, y: 150 }); await call("type_text", { text: `echo digitado > ${T}/typed` }); await call("press_keys", { keys: "enter" }); await sleep(800);
  assert.strictEqual(fs.readFileSync(T + "/typed", "utf8").trim(), "digitado");
  console.log("agente ok");

  // app
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 393, height: 830 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.exposeFunction("nHttp", async (m, url, h, body) => {
    if (m === "GET") return [200, '{"data":[{"id":"anthropic/claude-sonnet-4.5"},{"id":"x/y"}]}'];
    const q = JSON.parse(body); reqs.push({ url, h: JSON.parse(h), q });
    const s = script.shift(); if (s === "hang") { await sleep(3000); return [0, "cancelado"]; }
    return typeof s === "number" ? [s, '{"error":{"message":"falhou"}}'] : [200, JSON.stringify({ choices: [{ message: { role: "assistant", ...s } }] })];
  });
  await p.exposeFunction("nPc", pc);
  await p.addInitScript(() => { window.Android = {
    http: (id, m, u, h, b) => nHttp(m, u, h, b).then((r) => onNative(id, ...r)), pc: (id, h, c, b) => nPc(h, c, b).then((r) => onNative(id, ...r)),
    cancel: (id) => onNative(id, 0, "cancelado"), copy: () => {}, keepScreenOn: () => {} }; });
  await p.goto("file://" + ROOT + "/app/assets/index.html"); await p.screenshot({ path: OUT + "/1-inicio.png" });
  await p.fill("#input", "oi"); await p.click("#send"); await p.waitForSelector("#setModal.open"); // sem chave -> configurações
  await p.fill('[data-k="openrouter"]', "k-teste"); await p.click("#testKey"); await p.waitForSelector("#keyResult.good");
  await p.setInputFiles("#photo", OUT + "/foto.png"); await p.waitForSelector(".hero-logo.has-photo", { state: "attached" });
  await p.fill("#pcHost", HOST); await p.fill("#pcCode", "AAAA"); await p.click("#testPc"); await p.waitForSelector("#pcResult.bad", { timeout: 9000 });
  await p.fill("#pcCode", code.toLowerCase()); await p.click("#testPc"); await p.waitForSelector("#pcResult.good", { timeout: 9000 });
  await p.screenshot({ path: OUT + "/2-config.png" }); await p.evaluate(() => onBack()); await p.screenshot({ path: OUT + "/3-pc.png" });
  // negar, permitir, captura
  script = [{ content: "Vou olhar.", tool_calls: [tc("1", "screenshot", {}), tc("2", "run_command", { command: `touch ${T}/negado` })] },
    { content: null, tool_calls: [tc("3", "run_command", { command: `echo feito > ${T}/ok; cat ${T}/ok` })] }, { content: "Pronto, **terminei**.\n\n1. um\n2. dois\n\n```sh\nls <b>\n```\n<img src=x onerror=alert(1)>" }];
  await p.fill("#input", "faça o teste"); await p.click("#send");
  await p.click(".ask .btn:not(.primary)"); await p.waitForSelector(".step.err"); await p.waitForSelector(".ask .primary"); await p.screenshot({ path: OUT + "/4-pedir.png" });
  await p.click(".ask .primary"); await p.waitForSelector(".msg-body strong"); await p.waitForSelector(".msg-actions"); await p.screenshot({ path: OUT + "/5-fim.png" });
  assert(!fs.existsSync(T + "/negado")); assert(fs.existsSync(T + "/ok")); assert.strictEqual(await p.locator(".msg-body img[src=x]").count(), 0);
  const w = reqs[1].q.messages; assert.deepStrictEqual(w.map((m) => m.role), ["system", "user", "assistant", "tool", "tool", "user"]); assert.match(w[4].content, /negou/); assert(w[5].content[1].image_url.url.length > 1000);
  // automático
  await p.click("#pcChip"); await p.check("#auto"); await p.evaluate(() => onBack());
  script = [{ tool_calls: [tc("4", "run_command", { command: `touch ${T}/auto` })] }, { content: "Feito." }];
  await p.fill("#input", "agora direto"); await p.click("#send"); await p.waitForFunction(() => document.querySelectorAll(".msg-actions").length === 2); assert(fs.existsSync(T + "/auto"));
  // parar, erro e seguir conversando
  script = ["hang"]; await p.fill("#input", "demore"); await p.click("#send"); await p.waitForSelector(".send.stop"); await sleep(1500); await p.click("#send"); await p.waitForSelector(".send:not(.stop)");
  script = [401]; await p.fill("#input", "erro"); await p.click("#send"); await p.waitForSelector(".msg-error"); assert.match(await p.textContent(".msg-error"), /chave inválida/);
  await p.waitForSelector(".send:not(.stop)");
  // recarregar mantém conversa; PC fechado dá erro claro
  await p.reload(); await p.click("#openSidebar"); await sleep(300); await p.click("#history li .h-title"); assert.strictEqual(await p.locator(".msg.user").count(), 4);
  agent.kill(); await sleep(300); await p.fill("#input", "oi"); await p.click("#send"); await p.waitForSelector(".msg-error"); assert.match(await p.textContent(".msg-error"), /Acesso pelo celular/);
  await p.click("#modelPill"); await sleep(300); await p.screenshot({ path: OUT + "/6-modelos.png" }); assert(await p.evaluate(() => document.querySelector("#modelModal .modal-panel").getBoundingClientRect().right <= innerWidth));
  assert.deepStrictEqual(errs, []); console.log("app ok"); xt.kill(); await b.close(); process.exit(0);
})().catch((e) => { console.error(e, "\nLOG:", log.slice(-1500)); agent.kill(); process.exit(1); });
