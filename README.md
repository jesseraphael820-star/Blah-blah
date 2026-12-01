# Battle Island 3D

Mini battle royale 3D inspirado em jogos como Free Fire, feito com Three.js. Roda no navegador do Android (e no PC) e pode ser instalado na tela inicial como PWA. Todos os modelos são low-poly gerados por código, sem assets externos.

## Como jogar no Android
1. Hospede a pasta (GitHub Pages, Netlify, ou localmente com `python3 -m http.server` na mesma rede Wi-Fi e abrir `http://IP-DO-PC:8000`).
2. Abra no Chrome, toque em **JOGAR** (entra em tela cheia/paisagem).
3. Menu do Chrome → **Instalar app / Adicionar à tela inicial** para jogar offline.

## Controles
- **Celular:** joystick à esquerda, arraste à direita para mirar, botão ATIRAR (arrastar sobre ele também mira), PULAR, RECAR.
- **PC:** WASD, mouse (clique para travar o cursor), clique = atirar, Espaço = pular, R = recarregar.

## Regras
- 25 jogadores (você + 24 bots) numa ilha com prédios, caixas, árvores e pedras.
- Itens: 🟢 vida, 🔵 escudo, 🟡 munição. Bots eliminados largam item.
- A zona segura fecha em 5 fases e causa dano fora dela. Seja o último vivo.

## Otimização para celular
- Pixel ratio limitado a 1.5, sem sombras dinâmicas, materiais Lambert flat-shaded.
- Árvores, caixas e pedras usam `InstancedMesh` (poucos draw calls).
- Projeto inteiro com ~700 KB (o grosso é o Three.js); sem texturas.

## Arquivos
`index.html` (UI/HUD) · `game.js` (jogo) · `lib/three.module.min.js` · `sw.js` + `manifest.webmanifest` (PWA)
