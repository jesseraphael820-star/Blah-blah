# A Chave do 302 — novelinha em primeira pessoa (4K, 60 fps)

Curta de ~3min28s, em PT-BR, filmado inteiramente pelos olhos do Léo.
Tudo é gerado por código neste repositório: vozes, efeitos, música, cenários e personagens.

## Elenco

| Personagem | Quem é | Voz (TTS neural Kokoro, PT-BR) |
|---|---|---|
| **Léo** (câmera/POV) | o protagonista | `pm_alex` |
| **Marina** | irmã do Léo, corajosa e sem paciência | `pf_dora` |
| **Rafa** | melhor amigo, piadista, sempre comendo | mistura `pm_alex` + `am_puck` |
| **Dona Cida** | vizinha do 301, de bobs no cabelo | mistura `pf_dora` + `bf_isabella`, mais lenta |
| **Seu Osvaldo** | porteiro misterioso | mistura `pm_santa` + `em_santa`, −3 semitons |

## Cenas

1. **Apartamento 204, 03:07.** O celular vibra no escuro: *"NÃO ABRA A PORTA DO 302."* Batidas na porta.
2. **Cartela de título.**
3. **Corredor do 3º andar.** Dona Cida conta do seu Jair, que sumiu há 15 anos. Passos do lado de dentro do 302; a luz falha.
4. **Portaria.** Seu Osvaldo entrega a chave, que está quente: "alguém devolveu ela hoje à noite."
5. **Porta do 302.** A porta range e abre.
6. **Dentro do 302.** Bolo, vela acesa e uma carta: o apartamento é do Léo, deixado por Jair, que era o pai dele e da Marina.
   Quem mandou a mensagem foi o Osvaldo, a pedido do pai. Vem a piada do boleto do condomínio e depois a última mensagem:
   *"Agora não abra o 303."* — "Essa não fui eu." Batidas na parede. **CONTINUA...**

## Como é feito

| Etapa | Arquivo | O que faz |
|---|---|---|
| Roteiro | `script.py` | linha do tempo: falas, câmera, objetos, sons |
| Vozes | `voices.py`, `kokoro_pt.py` | Kokoro-82M (ONNX), fonemas PT-BR via espeak-ng, e daí os dados de lip-sync por quadro |
| Áudio | `mix.py` | reverberação por ambiente, pan estéreo de quem fala, ~20 efeitos sintetizados, ambiências, trilha de suspense e de piano, ducking |
| Cenários | `engine.py`, `sets.py` | motor 3D próprio sobre skia: câmera em perspectiva, texturas procedurais, luz por vértice |
| Personagens | `people.py` | figuras vetoriais articuladas com boca sincronizada ao áudio, piscadas, olhar e emoções |
| Vídeo | `render.py` | quadros 3840×2160 a 60 fps, mãos em primeira pessoa, legendas, codificação em paralelo (x264) |

```bash
pip install sherpa-onnx piper-tts onnxruntime skia-python scipy soundfile
# modelos: kokoro-multi-lang-v1_0 (github.com/k2-fsa/sherpa-onnx/releases, tag tts-models)
python3 voices.py
python3 mix.py
python3 render.py --workers 4 --out build/video4k
ffmpeg -f concat -i build/video4k/list.txt -i build/audio/mix.wav -c:v copy -c:a aac \
       -af loudnorm=I=-16:TP=-1.5 build/A_Chave_do_302_4K.mp4
```

## Limitações (honestas)

- Este ambiente não tem GPU nem modelo de geração de vídeo fotorrealista. Por isso o visual é
  **animação 3D/ilustrada**, não pessoas filmadas.
- A sincronia labial vem do próprio áudio: abertura da boca pela energia da voz e forma pelo espectro.
  Não são visemas fonéticos completos.
- As vozes são TTS neural (Kokoro). Soam naturais, mas a emoção é limitada, e as risadas são faladas ("rá, rá").
