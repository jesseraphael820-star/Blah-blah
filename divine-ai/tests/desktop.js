// Versão de Windows (servidor local) testada no Linux: ferramentas reais, IA simulada.
const { chromium } = require("playwright"), { spawn } = require("child_process"), fs = require("fs"), os = require("os"), assert = require("assert");
const OUT = process.argv[2], T = fs.mkdtempSync(os.tmpdir() + "/dw-"), U = "http://127.0.0.1:8798";
const app = spawn("python3", ["-B", __dirname + "/../pc/divine_app.py"], { env: { ...process.env, DIVINE_APP_PORT: "8798", DIVINE_DATA: T, DIVINE_BROWSER: "none", HOME: T } });
let log = ""; app.stdout.on("data", (d) => (log += d)); app.stderr.on("data", (d) => (log += d));
const tc = (id, name, a) => ({ id, type: "function", function: { name, arguments: JSON.stringify(a) } });
(async () => {
  for (let i = 0; i < 60 && !log.includes("aberta"); i++) await new Promise((r) => setTimeout(r, 100));
  const tok = fs.readFileSync(T + "/token", "utf8");
  const post = (h, p = "/b/tool", b = '{"name":"info"}') => fetch(U + p, { method: "POST", headers: h, body: b });
  assert.strictEqual((await post({})).status, 403); assert.strictEqual((await post({ "X-Divine-Token": tok })).status, 200);
  assert.strictEqual((await fetch(U + "/../pc/divine_pc.py")).status, 404); assert.strictEqual((await fetch(U.replace("127.0.0.1", "localhost") + "/")).status, 404);
  assert.strictEqual((await post({ "X-Divine-Token": tok }, "/b/http", '{"url":"http://x","headers":{},"method":"GET","body":""}')).headers.get("x-status"), "0");
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1100, height: 800 } }), errs = [];
  p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  const script = [{ tool_calls: [tc("1", "run_command", { command: `echo oi > ${T}/ok` })] }, { content: "Feito." }, { tool_calls: [tc("2", "run_command", { command: "sleep 40" })] }];
  await p.route("**/b/http", (r) => r.fulfill({ status: 200, headers: { "X-Status": "200" }, body: JSON.stringify({ choices: [{ message: { role: "assistant", ...script.shift() } }] }) }));
  await p.goto(U + "/#" + tok); assert(!p.url().includes(tok)); await p.click("#openSettings"); assert(!(await p.isVisible("#pcHost")));
  await p.fill('[data-k="openrouter"]', "k"); await p.evaluate(() => onBack()); await p.waitForTimeout(500); await p.screenshot({ path: OUT + "/d1.png" });
  await p.fill("#input", "teste"); await p.press("#input", "Enter"); await p.click(".ask .primary"); await p.waitForSelector(".msg-actions"); assert(fs.existsSync(T + "/ok"));
  await p.screenshot({ path: OUT + "/d2.png" });
  await p.fill("#input", "demore"); await p.press("#input", "Enter"); await p.click(".ask .primary"); await p.waitForTimeout(700); const t = Date.now(); await p.click("#send"); await p.waitForSelector(".send:not(.stop)");
  const again = await post({ "X-Divine-Token": tok }, "/b/tool", '{"name":"list_dir"}'); assert.strictEqual(again.status, 200); assert(Date.now() - t < 5000); // comando foi morto e liberou a fila
  assert.deepStrictEqual(errs, []); console.log("desktop ok"); await b.close(); app.kill(); process.exit(0);
})().catch((e) => { console.error(e, log.slice(-800)); app.kill(); process.exit(1); });
