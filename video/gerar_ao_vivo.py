import re, ast, json
D = ast.literal_eval(re.search(r"^D = (\{.*?^\})", open("gerar_video.py").read(), re.S | re.M).group(1))
TAU = {"Minecraft":8,"GTA V":7,"Skyrim":6,"The Witcher 3":5,"Red Dead Redemption 2":4,"Wii Sports":3.5,"Stardew Valley":5,"Elden Ring":3,"Mario Kart 8 (+Deluxe)":6,"PUBG":3,"Overwatch":3}
games = []
for y, items in D.items():
    for i, (n, v, p) in enumerate(items):
        proj = "projeção" in n
        games.append({"n": n.replace(" (projeção)", ""), "L": v, "p": p, "r": round(y + 0.15 + 0.1*i, 2), "tau": TAU.get(n, 2.0), "proj": proj, "end": 2028 if proj else 2026})
html = open("ao_vivo_template.html").read().replace("__GAMES__", json.dumps(games, ensure_ascii=False))
open("ao_vivo.html", "w").write(html)
