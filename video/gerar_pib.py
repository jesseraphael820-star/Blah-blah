"""PIB dos países, bar chart race vertical 9:16 com música sintetizada. Uso: python3 gerar_pib.py saida.mp4"""
import sys, subprocess, math, wave, os
import numpy as np
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

W, H, FPS = 1080, 1920, 30
YR = [1990,1995,2000,2005,2010,2015,2020,2025,2030]
# PIB nominal, US$ bilhões (aprox., de memória, base Banco Mundial/FMI). 2025+ = projeção. A Ásia, E Europa, M Américas, O Oceania
P = {
"Estados Unidos":("M",[5963,7640,10250,13040,15050,18240,21350,30300,36000]),
"China":("A",[361,734,1211,2286,6087,11062,14687,18700,25000]),
"Japão":("A",[3132,5545,4968,4831,5760,4445,5040,4190,4900]),
"Alemanha":("E",[1764,2600,1950,2850,3400,3360,3890,4740,5600]),
"Reino Unido":("E",[1093,1344,1657,2540,2490,2930,2700,3960,4700]),
"França":("E",[1270,1600,1360,2200,2650,2440,2630,3360,3900]),
"Índia":("A",[321,360,468,820,1676,2104,2674,4190,5900]),
"Itália":("E",[1240,1170,1150,1790,2140,1840,1900,2550,2900]),
"Canadá":("M",[590,590,740,1170,1620,1560,1650,2230,2700]),
"Brasil":("M",[460,770,655,890,2210,1800,1480,2170,2700]),
"Rússia":("E",[517,395,260,764,1525,1360,1490,2200,2700]),
"Coreia do Sul":("A",[283,566,576,898,1144,1466,1645,1870,2250]),
"México":("M",[263,360,708,877,1057,1171,1090,1850,2200]),
"Espanha":("E",[535,590,596,1170,1360,1200,1280,1800,2100]),
"Austrália":("O",[311,368,415,693,1150,1350,1360,1800,2150]),
"Indonésia":("A",[106,202,165,286,755,861,1060,1430,1900]),
"Turquia":("A",[150,170,273,507,780,934,720,1330,1700]),
"Países Baixos":("E",[295,440,420,760,840,760,910,1300,1500]),
"Arábia Saudita":("A",[117,143,189,328,528,654,700,1160,1400]),
"Suíça":("E",[262,330,276,400,590,700,740,950,1050]),
"Argentina":("M",[142,258,284,200,424,594,389,680,800]),
}
COL = {"A":"#ff6b4d","E":"#4d9bff","M":"#3ddc84","O":"#b48cff"}
LEG = {"A":"Ásia","E":"Europa","M":"Américas","O":"Oceania"}
BG, FG, GOLD = "#0b0e1a", "#ffffff", "#ffb400"
T0, T1, RATE, TOP = 1990.0, 2030.0, 0.9, 10
names = list(P)
def val(n, t):
    s = P[n][1]; i = 0
    while i < len(YR)-2 and t >= YR[i+1]: i += 1
    f = min(1, max(0, (t-YR[i])/(YR[i+1]-YR[i]))); return s[i] + (s[i+1]-s[i])*f
def fmt(v):
    r = f"{v/1000:,.1f} tri" if v >= 1000 else f"{v:,.0f} bi"
    return r.replace(",", "X").replace(".", ",").replace("X", ".")

fig = plt.figure(figsize=(W/100, H/100), dpi=100, facecolor=BG)
ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off")
PT = 0.72  # px -> pt
def txt(x, y, s, px, color=FG, ha="left", weight="bold", alpha=1):
    ax.text(x, y, s, fontsize=px*PT, color=color, ha=ha, va="center", fontweight=weight, alpha=alpha)
def grab():
    fig.canvas.draw(); return np.asarray(fig.canvas.buffer_rgba())[..., :3].tobytes()

def header(yr, t):
    txt(W/2, 105, "AS MAIORES ECONOMIAS", 58, ha="center", weight="heavy")
    txt(W/2, 178, "PIB DO MUNDO · 1990 → 2030", 34, GOLD, "center")
    x = 54
    for k in LEG:
        ax.add_patch(Rectangle((x, 232), 24, 24, color=COL[k])); txt(x+34, 245, LEG[k], 24, "#aab0c8", weight="normal"); x += 70+len(LEG[k])*15
    txt(W/2, 300, "US$ nominal, valores aproximados" + (" · 2025+ projeção" if yr >= 2025 else ""), 22, GOLD if yr >= 2025 else "#8b92ad", "center", "normal")
    ax.add_patch(Rectangle((54, 1635), 972, 12, color="#252a44"))
    ax.add_patch(Rectangle((54, 1635), 972*(t-T0)/(T1-T0), 12, color=GOLD))
    txt(W/2, 1770, str(yr), 190, ha="center", weight="heavy")

def music_cards(kind, k):
    ax.clear(); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off")
    a = min(1, k*3)
    txt(W/2, 760, "AS MAIORES", 120, ha="center", weight="heavy", alpha=a)
    txt(W/2, 900, "ECONOMIAS", 120, ha="center", weight="heavy", alpha=a)
    txt(W/2, 1060, "1990 → 2030", 76, GOLD, "center", alpha=a)
    return grab()

state = {n: [TOP+1.0, 0.0] for n in names}; maxD = 6000.0; leader = None; blips = []
def step(t, dt, frameno):
    global maxD, leader
    vals = {n: val(n, t) for n in names}
    order = sorted(names, key=lambda n: -vals[n]); rank = {n: i for i, n in enumerate(order)}
    maxD += (vals[order[0]]-maxD)*min(1, dt*2.2)
    if order[:2] != leader:
        if leader is not None: blips.append(frameno/FPS)
        leader = order[:2]
    kk = min(1, dt*7)
    for n in names:
        inn = rank[n] < TOP
        s = state[n]; s[0] += ((rank[n] if inn else TOP+0.8)-s[0])*kk; s[1] += ((1.0 if inn else 0.0)-s[1])*kk
    return vals
def race_frame(t, frameno):
    vals = step(t, 1/FPS, frameno)
    ax.clear(); ax.set_xlim(0, W); ax.set_ylim(H, 0); ax.axis("off")
    top, rowH, labX, barX, barW = 384, 111.0, 318, 336, 575
    for n in sorted(names, key=lambda n: state[n][0]):
        y, a = state[n]
        if a < 0.02: continue
        yy = top + y*rowH; w = min(barW, max(3, vals[n]/maxD*barW)); bh = 80
        ax.add_patch(Rectangle((barX, yy), w, bh, color=COL[P[n][0]], alpha=a))
        txt(labX, yy+bh/2, n, 29, ha="right", alpha=a); txt(barX+w+14, yy+bh/2, fmt(vals[n]), 31, ha="left", weight="heavy", alpha=a)
    yr = int(min(t, T1)); header(yr, t)
    return grab()

# ---------- música (sintetizada) ----------
SR = 44100
def synth(dur, blips):
    buf = np.zeros(int((dur+1)*SR)); rng = np.random.default_rng(1)
    def put(start, x):
        i = int(start*SR); x = x[:max(0, len(buf)-i)]; buf[i:i+len(x)] += x
    def tone(kind, f, start, d, vol):
        t = np.arange(int(d*SR))/SR; ph = (f*t) % 1
        w = {"tri": 2*np.abs(2*ph-1)-1, "saw": 2*ph-1, "sq": np.sign(np.sin(2*np.pi*f*t))}[kind]
        put(start, w*vol*(0.0008/vol)**(t/d)*np.minimum(1, t/0.004))
    def kick(s):
        t = np.arange(int(0.2*SR))/SR; f = 150*(40/150)**np.minimum(1, t/0.12)
        put(s, np.sin(2*np.pi*np.cumsum(f)/SR)*0.5*(0.002)**np.minimum(1, t/0.16))
    def noise(s, d, vol, lp=None):
        n = rng.uniform(-1, 1, int(d*SR)); n = np.diff(n, prepend=0)
        if lp: k = np.ones(lp)/lp; n = np.convolve(n, k, "same")*2
        t = np.arange(len(n))/SR; put(s, n*vol*(0.001/vol)**(t/d))
    BPM = 124; stp = 60/BPM/2; prog = [[57,60,64],[53,57,60],[48,52,55],[55,59,62]]; bass = [45,41,36,43]
    mel = [0,2,4,2,5,4,2,0,4,5,7,5,4,2,4,-1]; scale = [69,72,74,76,79,81,84,88]
    f = lambda m: 440*2**((m-69)/12)
    i, tm = 0, 0.05
    while tm < dur:
        bar, s = (i//8) % 4, i % 8; ch = prog[bar]
        tone("tri", f(ch[s % 3]+12), tm, stp*0.9, 0.16)
        if s % 2 == 0: tone("saw", f(bass[bar]), tm, stp*1.8, 0.13)
        if s in (0, 4): kick(tm)
        if s in (2, 6): noise(tm, 0.12, 0.35, 6)
        noise(tm+stp/2, 0.05, 0.12)
        m = mel[i % 16]
        if m >= 0 and (i//16) % 2 == 1: tone("sq", f(scale[m % 8]), tm, stp*1.5, 0.07)
        tm += stp; i += 1
    for b in blips:
        t = np.arange(int(0.22*SR))/SR; fr = 880*2**(np.minimum(1, t/0.12)); ph = np.cumsum(fr)/SR
        put(b, np.sign(np.sin(2*np.pi*ph))*0.12*(0.008)**(t/0.2))
    buf = buf[:int(dur*SR)]; buf *= np.minimum(1, (len(buf)-np.arange(len(buf)))/(SR*1.5))
    return (buf/np.max(np.abs(buf))*0.85*32767).astype(np.int16)

out = sys.argv[1]; tmpv = out + ".video.mp4"
ff = subprocess.Popen(["ffmpeg","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
    "-c:v","libx264","-pix_fmt","yuv420p","-crf","20","-movflags","+faststart",tmpv], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
intro = FPS*2
for i in range(intro): ff.stdin.write(music_cards("i", i/intro))
n = 0; t = T0
while t < T1:
    ff.stdin.write(race_frame(t, intro+n)); n += 1; t = T0 + n*RATE/FPS
for k in range(FPS*2): ff.stdin.write(race_frame(T1, intro+n+k))
ff.stdin.close(); ff.wait()
total = (intro+n+FPS*2)/FPS
wav = out + ".wav"
with wave.open(wav, "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(synth(total, [b for b in blips]).tobytes())
subprocess.run(["ffmpeg","-y","-loglevel","error","-i",tmpv,"-i",wav,"-c:v","copy","-c:a","aac","-b:a","160k","-shortest","-movflags","+faststart",out], check=True)
os.remove(tmpv); os.remove(wav)
print("ok", round(total,1), "s; blips:", [round(b-2,1) for b in blips])
