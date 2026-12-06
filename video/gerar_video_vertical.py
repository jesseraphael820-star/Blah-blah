"""Versão vertical 9:16 (1080x1920) para redes sociais. Uso: python3 gerar_video_vertical.py saida.mp4"""
import re, ast, subprocess, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt, numpy as np
src = open("gerar_video.py").read()
D = ast.literal_eval(re.search(r"^D = (\{.*?^\})", src, re.S | re.M).group(1))
COL = {"N":"#ff4d4d","R":"#ffb400","A":"#27c4f4","S":"#4d7cff","M":"#3ddc84","O":"#b48cff"}
LEG = {"N":"Nintendo","R":"Rockstar","A":"Activision","S":"PlayStation","M":"Xbox/Bethesda","O":"Outros"}
BG, FG = "#0b0e1a", "#ffffff"
FPS, GROW, HOLD, OUT = 30, 16, 20, 6
W, H = 1080, 1920
fig = plt.figure(figsize=(W/100, H/100), dpi=100, facecolor=BG)
ax = fig.add_axes([0.05, 0.19, 0.90, 0.58], facecolor=BG)
def back(t, s=1.9): t -= 1; return t*t*((s+1)*t+s)+1
def fmt(v): return f"{v:,.1f} mi".replace(",", "X").replace(".", ",").replace("X", ".")
def clear():
    ax.clear(); ax.axis("off")
    for a in list(fig.texts): a.remove()
    fig.patches.clear()
def frame(year, f):
    clear()
    items = D[year]; n = len(items); mx = max(v for _, v, _ in items)
    ax.set_xlim(0, mx*1.30); ax.set_ylim(n-0.1, -0.2)
    out = max(0, (f-(GROW+HOLD))/OUT)  # 0..1 saída
    for i, (name, v, p) in enumerate(items):
        t = min(1, max(0, (f - i*2)/GROW))
        k = back(t) * (1-out) if t < 1 else (1-out)
        k = max(k, 0); disp = v*max(min(t,1),0)*(1-out)
        proj = "projeção" in name
        ax.barh(i+0.3, v*k, height=0.46, color=COL[p], alpha=0.6 if proj else 1, hatch="//" if proj else None, edgecolor=BG, linewidth=0)
        a = min(1, t*2)*(1-out)
        ax.text(0, i-0.12, name.replace(" (projeção)", ""), color="white", fontsize=27, fontweight="bold", va="center", alpha=a)
        ax.text(v*k + mx*0.015, i+0.3, fmt(disp), color=FG, fontsize=25, fontweight="bold", va="center", alpha=a)
    fig.text(0.5, 0.925, "OS JOGOS MAIS VENDIDOS", color=FG, fontsize=44, fontweight="bold", ha="center")
    fig.text(0.5, 0.89, "DE CADA ANO · 1999 → 2027", color="#ffb400", fontsize=28, fontweight="bold", ha="center")
    pop = 1 + 0.12*max(0, 1-f/6)
    fig.text(0.5, 0.095, str(year), color=FG, fontsize=130*pop, fontweight="heavy", ha="center", va="center")
    frac = (year-1999)/28
    fig.patches.append(plt.Rectangle((0.05, 0.16), 0.9, 0.006, transform=fig.transFigure, color="#252a44"))
    fig.patches.append(plt.Rectangle((0.05, 0.16), 0.9*frac, 0.006, transform=fig.transFigure, color="#ffb400"))
    x = 0.05
    for kk in COL:
        fig.patches.append(plt.Rectangle((x, 0.826), 0.018, 0.01, transform=fig.transFigure, color=COL[kk]))
        fig.text(x+0.024, 0.831, LEG[kk], color="#aab0c8", fontsize=13, va="center"); x += 0.05+len(LEG[kk])*0.0108
    if year >= 2024:
        fig.text(0.5, 0.855, "2026–27: projeções ilustrativas" if year >= 2026 else "2024–25: vendas em andamento (estimativa)", color="#ffb400", fontsize=14, ha="center", va="center")
    fig.canvas.draw(); return np.asarray(fig.canvas.buffer_rgba())[..., :3].tobytes()
def intro(t):
    clear(); a = min(1, t*3); s = back(min(1, t*2))
    fig.text(0.5, 0.58, "OS JOGOS", color=FG, fontsize=90*s, fontweight="heavy", ha="center", alpha=a)
    fig.text(0.5, 0.50, "MAIS FAMOSOS", color=FG, fontsize=90*s, fontweight="heavy", ha="center", alpha=a)
    fig.text(0.5, 0.40, "1999 → 2027", color="#ffb400", fontsize=64, fontweight="bold", ha="center", alpha=a)
    fig.canvas.draw(); return np.asarray(fig.canvas.buffer_rgba())[..., :3].tobytes()
ff = subprocess.Popen(["ffmpeg","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
    "-c:v","libx264","-pix_fmt","yuv420p","-crf","20","-movflags","+faststart",sys.argv[1]], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
for i in range(FPS*2): ff.stdin.write(intro(i/(FPS*2)))
for y in sorted(D):
    for f in range(GROW+HOLD+OUT): ff.stdin.write(frame(y, f))
    print(y, flush=True)
ff.stdin.close(); ff.wait()
