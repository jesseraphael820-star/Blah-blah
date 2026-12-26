# Divine AI (Android) + controle do PC

- `app/`: o app. Chat com a Divine AI 1.0 e os outros modelos, usando a chave de API do usuário, que fica só no celular.
- `pc/`: o agente do PC (`iniciar.bat` no Windows; `python3 divine_pc.py` no Linux). Mostra o endereço e o código para pôr em Configurações > Meu PC.

A IA roda pelo celular e pede ações ao agente: comandos, arquivos, tela, mouse e teclado.
Por padrão, o app pede aprovação para tudo que altera o PC; "Acesso total sem perguntar" desliga isso.

## Segurança

- O agente só funciona com a janela aberta, só aceita rede local (ou Tailscale) e exige o código de pareamento.
- Cada pedido é assinado com HMAC-SHA256 e um nonce de uso único. O código não trafega na rede.
- O conteúdo trafega sem criptografia na rede local: use só em Wi-Fi confiável.
- `divine_pc.py --novo-codigo` troca o código. Não abra a porta 8765 no roteador.

## Compilar e testar

`build.sh` explica como compilar. A chave de assinatura não fica no repositório; sem a mesma chave, o Android não aceita atualizar por cima.
Teste: `LC_ALL=C.UTF-8 xvfb-run -s "-screen 0 1920x1080x24" node tests/e2e.js pasta` (precisa de `foto.png` na pasta, playwright, xdotool, imagemagick e xterm).
