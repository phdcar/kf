# Instruções para o Claude neste repositório

## Versão do app (obrigatório)

Toda mudança que vá para o app (`app.js`, `app.css`, `index.html`, `objecoes.js`, `arvore*.js` etc.) sobe a versão.
Nunca editar o número à mão: os quatro lugares precisam mudar juntos.

1. Antes do commit, rodar `node scripts/versao.mjs N`, onde N é o `VERSAO` atual + 1 (ver `const VERSAO` em `app.js`).
2. O comando troca `app.js`, `version.json` e `index.html` e roda `node scripts/checar-versao.mjs`.
3. A checagem precisa passar (saída 0) antes do `git commit` e do `git push`.
4. Se a checagem falhar, não enviar: rodar o comando de novo com o número certo.

Mudanças só de documentação ou de `scripts/` não precisam subir a versão do app.
