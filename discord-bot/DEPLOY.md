# Hospedar o CipherForge Bot (24/7)

Um bot de Discord precisa de um processo rodando o tempo todo. Escolha UM host.
Em todos, o token vai numa variável de ambiente `DISCORD_TOKEN` (não deixe no código
se o repositório for público).

## Opção 1 — Railway (mais fácil, conecta no GitHub)
1. railway.app → New Project → Deploy from GitHub repo → selecione este repo.
2. Settings → **Root Directory**: `discord-bot`
3. Variables → adicione `DISCORD_TOKEN` = seu token.
4. Deploy. Railway detecta Node pelo package.json e roda `npm start`.
   (Opcional: `GUILD_ID` para registrar o comando na hora num servidor.)

## Opção 2 — VPS / servidor próprio (pm2, fica de pé sozinho)
```bash
# no servidor, dentro da pasta do bot:
npm install
npm install -g pm2
export DISCORD_TOKEN="seu-token"
pm2 start index.js --name cipherforge-bot
pm2 save && pm2 startup   # sobe sozinho no boot
```

## Opção 3 — Painel tipo Pterodactyl (egg de Node.js)
- Envie os arquivos (ou o ZIP) para o painel.
- Startup command: `node index.js`
- Install/build: `npm install`
- Variável de ambiente: `DISCORD_TOKEN`.

## Opção 4 — Docker (qualquer host de container: Fly.io, Render, seu Docker)
```bash
docker build -t cipherforge-bot .
docker run -d --restart=always -e DISCORD_TOKEN="seu-token" cipherforge-bot
```

Convide o bot com os escopos `bot` + `applications.commands`. Comando: `/obfuscar`.
