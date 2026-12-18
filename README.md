# CipherForge

Obfuscador de JavaScript **100% client-side**. Nenhum código sai do navegador.
Pipeline baseada em lexer real de JS (strings, comentários, regex e templates são
isolados antes de qualquer transformação), com foco em resistir a deobfuscação.

## Rodar

É estático. Abra `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8080   # depois http://localhost:8080
```

## Arquivos

| arquivo | papel |
|---|---|
| `index.html` | UI do estúdio + Defense Matrix |
| `styles.css` | tema |
| `engine.js`  | motor de obfuscação (`JSObf.obfuscate(src, opts)`), roda no browser e no Node |
| `app.js`     | wiring da UI, presets, copiar/baixar |

## Camadas (opções)

- `strings` — cada literal é RC4-cifrado + base64 e movido para um array global; o corpo só referencia índices.
- `rotate` — o array é emitido rotacionado; um IIFE auto-restaurável o realinha em runtime via checksum de duas entradas. Leitura estática do array pega lixo.
- `members` — `obj.api` → `obj[dec(i)]`, puxando nomes de propriedade para dentro do array cifrado.
- `numbers` — inteiros viram `0x..`.
- `selfDefend` — o decoder se auto-verifica com `search('(((.+)+)+)+$')`: inofensivo minificado, backtracking catastrófico se beautificado.
- `deadCode` — ruído e opaque predicates.
- `debugProtect` — loop de `debugger` via `Function` constructor (no-op com devtools fechado). Opcional.
- `consoleDisable` — sobrescreve `console.*` com no-ops. Opcional.
- `domainLock` — allowlist de hostnames; fora dela a execução aborta.

## API

```js
const { obfuscate } = require('./engine.js');
const { code, stats } = obfuscate(sourceString, {
  strings: true, rotate: true, members: true, numbers: true,
  selfDefend: true, deadCode: true,
  debugProtect: false, consoleDisable: false,
  domainLock: ''            // ex.: 'meusite.com, app.meusite.com'
});
```

## Testes

```bash
node test.js      # 32 casos: correção em 4 combinações de opções
node stress.js    # 200x com rotação, confere realinhamento
```

## Limites (honesto)

Obfuscação é defesa em profundidade, não criptografia. A chave RC4 viaja no bundle
porque o código precisa rodar no cliente — um analista com o ambiente de execução
em mãos pode, em último caso, recuperar a lógica. O objetivo é tornar a extração
cara. Segredos de verdade ficam no servidor.

O lexer trata ES5/ES6+ comum. Não renomeia identificadores locais (exige análise de
escopo via AST) e não faz control-flow flattening — ambos foram deixados de fora por
correção: feitos sem AST completo, quebram código. Templates literais são preservados
intactos (strings dentro de `${}` não são cifradas).
