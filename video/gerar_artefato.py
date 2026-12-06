import json, re, ast
src = open("gerar_video.py").read()
m = re.search(r"^D = (\{.*?^\})", src, re.S | re.M)
D = ast.literal_eval(m.group(1))
data = {str(y): [{"n": n, "v": v, "p": p} for n, v, p in items] for y, items in D.items()}
html = """<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Jogos mais vendidos de cada ano, 1999–2027</title>
<style>
:root{--bg:#0f1220;--fg:#e9ecf5;--mut:#8b92ad}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,Segoe UI,sans-serif}
.wrap{max-width:1000px;margin:0 auto;padding:24px 16px 32px}
h1{margin:0 0 4px;font-size:clamp(22px,4vw,32px)}.sub{color:var(--mut);font-size:14px;margin-bottom:18px}
#stage{position:relative;height:340px}
.row{position:absolute;left:0;right:0;height:46px;display:flex;align-items:center;transition:top .5s ease}
.lab{width:clamp(110px,28%,250px);text-align:right;padding-right:10px;font-weight:700;font-size:clamp(11px,1.8vw,14px);line-height:1.15}
.track{flex:1;position:relative;height:100%;display:flex;align-items:center}
.bar{height:34px;border-radius:0 4px 4px 0;transition:width .7s cubic-bezier(.2,.7,.2,1)}
.bar.proj{background-image:repeating-linear-gradient(45deg,rgba(0,0,0,.28) 0 5px,transparent 5px 10px);opacity:.7}
.val{margin-left:8px;font-size:14px;white-space:nowrap}
#year{position:absolute;right:0;bottom:-6px;font-size:clamp(56px,13vw,110px);font-weight:800;opacity:.88;pointer-events:none;line-height:1}
.ctl{display:flex;gap:12px;align-items:center;margin-top:26px}
button{background:#232844;color:var(--fg);border:0;border-radius:8px;padding:9px 16px;font-size:15px;cursor:pointer}
button:hover{background:#2e3558}input[type=range]{flex:1;accent-color:#f2a900}
.vids{display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start;margin-bottom:28px}
.vids figure{margin:0;flex:1 1 300px}.vids figure:first-child{flex:0 1 300px}
video{width:100%;border-radius:10px;background:#000;display:block}
figcaption{font-size:12px;color:var(--mut);margin-top:6px}h2{font-size:18px;margin:8px 0 14px}
.leg{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:16px;font-size:12px;color:#aab0c8}
.leg i{display:inline-block;width:11px;height:11px;border-radius:2px;margin-right:5px;vertical-align:-1px}
.note{margin-top:14px;font-size:12px;color:var(--mut);min-height:32px}.note b{color:#f2a900;font-weight:600}
</style></head><body><div class="wrap">
<h1>Jogos mais vendidos de cada ano</h1>
<div class="sub">Vendas totais aproximadas (milhões de unidades) · 1999–2027</div>
<div class="vids"><figure><video src="jogos_1999_2027_vertical.mp4" controls playsinline preload="metadata" loop></video><figcaption>Vertical 9:16 · Reels / TikTok / Shorts</figcaption></figure>
<figure><video src="jogos_1999_2027.mp4" controls playsinline preload="metadata" loop></video><figcaption>Horizontal 16:9 · YouTube / apresentações</figcaption></figure></div>
<h2>Versão interativa</h2>
<div id="stage"><div id="year">1999</div></div>
<div class="ctl"><button id="pp">⏸ Pausar</button><input id="sl" type="range" min="1999" max="2027" step="1" value="1999" aria-label="Ano"></div>
<div class="leg" id="leg"></div>
<div class="note" id="note"></div>
<div class="note">Valores arredondados e aproximados, de memória (sem fonte conferida). 2024–2025: vendas em andamento. 2026–2027: projeções ilustrativas, sem dados reais.</div>
</div>
<script>
const D=__DATA__;
const COL={N:"#e4453b",R:"#f2a900",A:"#2fa8cc",S:"#3d6fe0",M:"#4caf6a",O:"#9b7fd1"};
const LEG={N:"Nintendo / Pokémon",R:"Rockstar",A:"Activision / Blizzard",S:"PlayStation",M:"Xbox / Bethesda / Mojang",O:"Outros"};
const $=id=>document.getElementById(id),st=$("stage"),sl=$("sl"),pp=$("pp");
$("leg").innerHTML=Object.keys(LEG).map(k=>`<span><i style="background:${COL[k]}"></i>${LEG[k]}</span>`).join("");
const fmt=v=>v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})+" mi";
let rows=[],year=1999,playing=true,timer=null;
function render(y){
  year=y;sl.value=y;$("year").textContent=y;
  const items=D[y],mx=Math.max(...items.map(i=>i.v));
  st.style.height=(items.length*46+20)+"px";
  rows.forEach(r=>r.remove());rows=[];
  items.forEach((it,i)=>{
    const proj=/projeção/.test(it.n),r=document.createElement("div");
    r.className="row";r.style.top=(i*46)+"px";
    r.innerHTML=`<div class="lab">${it.n.replace(" (projeção)","")}</div><div class="track"><div class="bar${proj?" proj":""}" style="width:0;background:${COL[it.p]}"></div><span class="val" style="opacity:0">${fmt(it.v)}</span></div>`;
    st.appendChild(r);rows.push(r);
    const bar=r.querySelector(".bar"),val=r.querySelector(".val");
    requestAnimationFrame(()=>requestAnimationFrame(()=>{bar.style.transitionDelay=(i*60)+"ms";bar.style.width=(it.v/mx*86)+"%";val.style.transition="opacity .4s "+(i*60+400)+"ms";val.style.opacity=1;}));
  });
  $("note").innerHTML=y>=2026?"<b>Projeção:</b> valores ilustrativos, não são dados reais.":y>=2024?"Vendas ainda em andamento: estimativas.":"";
}
function tick(){if(!playing)return;timer=setTimeout(()=>{render(year>=2027?1999:year+1);tick()},2300)}
function setPlay(p){playing=p;pp.textContent=p?"⏸ Pausar":"▶ Reproduzir";clearTimeout(timer);if(p)tick()}
pp.onclick=()=>setPlay(!playing);
sl.oninput=()=>{clearTimeout(timer);render(+sl.value);if(playing)tick()};
render(1999);tick();
</script></body></html>"""
open("index.html","w").write(html.replace("__DATA__", json.dumps(data, ensure_ascii=False)))
