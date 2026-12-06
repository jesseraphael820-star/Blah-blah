"""Gera um bar chart race (1999-2027) dos jogos mais vendidos de cada ano.
Valores: vendas totais aproximadas, em milhões de unidades (fontes públicas, arredondadas).
2026-2027 são PROJEÇÕES editoriais. Uso: python3 gerar_video.py saida.mp4"""
import subprocess, sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

# Publisher: N Nintendo/Pokémon, R Rockstar, A Activision/Blizzard, S Sony, M Microsoft/Bethesda, O outros
D = {
1999:[("Pokémon Yellow",14.6,"N"),("Gran Turismo 2",9.4,"S"),("Final Fantasy VIII",8.6,"O"),("Super Smash Bros.",5.6,"N"),("Donkey Kong 64",5.3,"N"),("Resident Evil 3",3.5,"O")],
2000:[("Pokémon Gold/Silver",23.7,"N"),("The Sims",11.2,"O"),("Pokémon Crystal",6.4,"N"),("Final Fantasy IX",5.5,"O"),("Diablo II",4.0,"A"),("Majora's Mask",3.4,"N")],
2001:[("Gran Turismo 3",14.8,"S"),("GTA III",14.5,"R"),("Final Fantasy X",8.5,"O"),("Smash Bros. Melee",7.4,"N"),("Metal Gear Solid 2",7.0,"O"),("Halo: Combat Evolved",6.4,"M")],
2002:[("GTA: Vice City",17.5,"R"),("Pokémon Ruby/Sapphire",16.2,"N"),("Kingdom Hearts",6.4,"O"),("Super Mario Sunshine",5.5,"N"),("Warcraft III",4.5,"A"),("Metroid Prime",2.8,"N")],
2003:[("Pokémon FireRed/LeafGreen",12.0,"N"),("NFS Underground",7.2,"O"),("Mario Kart: Double Dash",7.0,"N"),("Call of Duty",4.0,"A"),("Star Wars: KOTOR",3.0,"O")],
2004:[("GTA: San Andreas",27.5,"R"),("Half-Life 2",12.0,"O"),("Halo 2",8.5,"M"),("Pokémon Emerald",6.3,"N"),("Metal Gear Solid 3",3.8,"O")],
2005:[("Nintendogs",24.0,"N"),("Mario Kart DS",23.6,"N"),("Animal Crossing: Wild World",11.7,"N"),("Resident Evil 4",11.0,"O"),("Call of Duty 2",5.9,"A"),("God of War",4.6,"S")],
2006:[("Wii Sports",82.9,"N"),("New Super Mario Bros.",30.8,"N"),("Wii Play",28.0,"N"),("Pokémon Diamond/Pearl",17.7,"N"),("Zelda: Twilight Princess",8.8,"N"),("Gears of War",6.0,"M")],
2007:[("Wii Fit",43.8,"N"),("CoD 4: Modern Warfare",15.7,"A"),("Halo 3",14.5,"M"),("Super Mario Galaxy",12.8,"N"),("Guitar Hero III",8.2,"A"),("Assassin's Creed",8.0,"O")],
2008:[("Mario Kart Wii",37.4,"N"),("GTA IV",25.0,"R"),("Smash Bros. Brawl",13.3,"N"),("Fallout 3",12.0,"M"),("Metal Gear Solid 4",6.0,"O"),("Gears of War 2",6.0,"M")],
2009:[("Wii Sports Resort",33.1,"N"),("New Super Mario Bros. Wii",30.3,"N"),("CoD: Modern Warfare 2",25.0,"A"),("Wii Fit Plus",21.1,"N"),("Pokémon HeartGold/SoulSilver",12.7,"N"),("Assassin's Creed II",9.0,"O")],
2010:[("CoD: Black Ops",30.0,"A"),("Pokémon Black/White",15.6,"N"),("Red Dead Redemption",15.0,"R"),("Halo: Reach",9.0,"M"),("Super Mario Galaxy 2",7.4,"N")],
2011:[("Minecraft",350.0,"M"),("Skyrim",60.0,"M"),("CoD: Modern Warfare 3",26.0,"A"),("Mario Kart 7",18.9,"N"),("Battlefield 3",15.0,"O"),("Super Mario 3D Land",12.0,"N")],
2012:[("Diablo III",30.0,"A"),("CoD: Black Ops II",29.0,"A"),("Borderlands 2",22.0,"R"),("New Super Mario Bros. 2",13.2,"N"),("Assassin's Creed III",12.0,"O"),("Halo 4",9.0,"M")],
2013:[("GTA V",220.0,"R"),("The Last of Us",17.0,"S"),("Pokémon X/Y",16.6,"N"),("Animal Crossing: New Leaf",13.3,"N"),("AC IV: Black Flag",12.0,"O")],
2014:[("Mario Kart 8 (+Deluxe)",69.0,"N"),("Destiny",20.0,"O"),("Pokémon Omega Ruby/Alpha Sapphire",14.0,"N"),("Smash Bros. 3DS/Wii U",9.6,"N"),("Watch Dogs",10.0,"O")],
2015:[("The Witcher 3",60.0,"O"),("CoD: Black Ops III",26.0,"A"),("Fallout 4",25.0,"M"),("Star Wars Battlefront",14.0,"O"),("Metal Gear Solid V",6.0,"O"),("Splatoon",4.9,"N")],
2016:[("Overwatch",50.0,"A"),("Stardew Valley",41.0,"O"),("Pokémon Sun/Moon",16.3,"N"),("Uncharted 4",15.0,"S"),("Final Fantasy XV",10.0,"O")],
2017:[("PUBG",75.0,"O"),("Zelda: Breath of the Wild",33.0,"N"),("Super Mario Odyssey",28.0,"N"),("Horizon Zero Dawn",24.0,"S"),("Persona 5",5.0,"O")],
2018:[("Red Dead Redemption 2",70.0,"R"),("Smash Bros. Ultimate",36.0,"N"),("Marvel's Spider-Man",33.0,"S"),("God of War",23.0,"S"),("Monster Hunter: World",21.0,"O")],
2019:[("Pokémon Sword/Shield",26.0,"N"),("Resident Evil 2 Remake",14.0,"O"),("Mortal Kombat 11",12.0,"O"),("Sekiro",10.0,"O"),("Death Stranding",5.0,"S")],
2020:[("Animal Crossing: New Horizons",47.0,"N"),("Cyberpunk 2077",30.0,"O"),("Ghost of Tsushima",13.0,"S"),("The Last of Us Part II",10.0,"S"),("Final Fantasy VII Remake",7.0,"O")],
2021:[("It Takes Two",20.0,"O"),("Pokémon Brilliant Diamond/Shining Pearl",15.3,"N"),("Monster Hunter Rise",14.0,"O"),("Resident Evil Village",10.0,"O"),("Metroid Dread",3.0,"N")],
2022:[("Elden Ring",30.0,"O"),("Pokémon Scarlet/Violet",26.0,"N"),("God of War Ragnarök",15.0,"S"),("Pokémon Legends: Arceus",14.9,"N"),("Splatoon 3",12.0,"N")],
2023:[("Hogwarts Legacy",34.0,"O"),("Zelda: Tears of the Kingdom",22.0,"N"),("Baldur's Gate 3",15.0,"O"),("Super Mario Bros. Wonder",14.0,"N"),("Spider-Man 2",11.0,"S")],
2024:[("Black Myth: Wukong",25.0,"O"),("Palworld",25.0,"O"),("Helldivers 2",15.0,"S"),("Dragon's Dogma 2",4.0,"O")],
2025:[("Mario Kart World",14.0,"N"),("Monster Hunter Wilds",10.0,"O"),("Battlefield 6",10.0,"O"),("Clair Obscur: Expedition 33",5.0,"O")],
2026:[("GTA VI (projeção)",25.0,"R"),("Pokémon (projeção)",10.0,"N"),("Marvel's Wolverine (projeção)",6.0,"S"),("Resident Evil Requiem (projeção)",6.0,"O")],
2027:[("Call of Duty 2027 (projeção)",20.0,"A"),("Pokémon Gen 10 (projeção)",18.0,"N"),("EA Sports FC 27 (projeção)",10.0,"O")],
}
COL = {"N":"#e4453b","R":"#f2a900","A":"#2fa8cc","S":"#3d6fe0","M":"#4caf6a","O":"#9b7fd1"}
LEG = {"N":"Nintendo / Pokémon","R":"Rockstar","A":"Activision / Blizzard","S":"PlayStation","M":"Xbox / Bethesda / Mojang","O":"Outros"}
BG, FG = "#0f1220", "#e9ecf5"
FPS, GROW, HOLD = 24, 18, 24
W, H = 1280, 720
plt.rcParams["font.family"] = "DejaVu Sans"

fig = plt.figure(figsize=(W/100, H/100), dpi=100, facecolor=BG)
ax = fig.add_axes([0.285, 0.10, 0.68, 0.70], facecolor=BG)

def ease(t): return 1-(1-t)**3

def frame(year, t):
    ax.clear(); ax.set_facecolor(BG)
    items = D[year]; n = len(items); mx = max(v for _, v, _ in items)
    ax.set_xlim(0, mx*1.18); ax.set_ylim(-0.6, n-0.4); ax.invert_yaxis()
    for i, (name, v, p) in enumerate(items):
        k = ease(min(1, max(0, (t - i*0.06)/0.7)))
        proj = "projeção" in name
        ax.barh(i, v*k, height=0.72, color=COL[p], alpha=0.55 if proj else 1,
                hatch="//" if proj else None, edgecolor=BG if proj else COL[p], linewidth=0)
        ax.text(-mx*0.015, i, name.replace(" (projeção)", ""), va="center", ha="right", color="white", fontsize=13, fontweight="bold", alpha=min(1,k*3), clip_on=False)
        ax.text(v*k + mx*0.012, i, f"{v*k:,.1f} mi".replace(",", "X").replace(".", ",").replace("X", "."), va="center", ha="left", color=FG, fontsize=14, alpha=min(1,k*3))
    ax.axis("off")
    for a in list(fig.texts): a.remove()
    fig.text(0.04, 0.92, "Jogos mais vendidos de cada ano", color=FG, fontsize=26, fontweight="bold", va="center")
    fig.text(0.04, 0.865, "Vendas totais aproximadas (milhões de unidades) · 1999–2027", color="#8b92ad", fontsize=13, va="center")
    fig.text(0.96, 0.10, str(year), color=FG, fontsize=88, fontweight="bold", ha="right", va="bottom", alpha=0.9)
    x = 0.04
    for kk in "NRASMO":
        fig.patches.append(plt.Rectangle((x, 0.045), 0.012, 0.02, transform=fig.transFigure, color=COL[kk]))
        fig.text(x+0.017, 0.055, LEG[kk], color="#aab0c8", fontsize=10, va="center"); x += [0.15,0.09,0.17,0.12,0.19,0.1][ "NRASMO".index(kk)]
    if year >= 2026:
        fig.text(0.96, 0.015, "2026–2027: valores projetados (ilustrativos)", color="#f2a900", fontsize=11, ha="right", va="center")
    elif year >= 2024:
        fig.text(0.96, 0.015, "Vendas ainda em andamento – estimativas", color="#8b92ad", fontsize=11, ha="right", va="center")
    for p in list(fig.patches)[:-0 or None]:
        pass
    fig.canvas.draw()
    return np.asarray(fig.canvas.buffer_rgba())[..., :3].tobytes()

def title_card(t):
    ax.clear(); ax.axis("off")
    for a in list(fig.texts): a.remove()
    fig.patches.clear()
    fig.text(0.5, 0.56, "Jogos Mais Famosos", color=FG, fontsize=54, fontweight="bold", ha="center", alpha=min(1,t*2))
    fig.text(0.5, 0.42, "1999 → 2027", color="#f2a900", fontsize=40, ha="center", alpha=min(1,t*2))
    fig.canvas.draw()
    return np.asarray(fig.canvas.buffer_rgba())[..., :3].tobytes()

out = sys.argv[1]
ff = subprocess.Popen(["ffmpeg","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),"-i","-",
                       "-c:v","libx264","-pix_fmt","yuv420p","-crf","20",out], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
for i in range(FPS*2): ff.stdin.write(title_card(i/(FPS*2)))
for y in sorted(D):
    fig.patches.clear()
    for f in range(GROW+HOLD): ff.stdin.write(frame(y, min(1, f/GROW)))
    print(y, flush=True)
for _ in range(FPS): ff.stdin.write(frame(2027, 1))
ff.stdin.close(); ff.wait()
