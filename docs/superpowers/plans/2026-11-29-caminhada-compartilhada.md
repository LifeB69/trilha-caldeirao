# Caminhada compartilhada: plano

> Execução inline (superpowers:executing-plans) com TDD; revisão independente no fim.

**Objetivo:** continuar a caminhada de outra pessoa depois de ler o QR dela, mantendo ritmo e estado.
**Projeto:** `docs/superpowers/specs/2026-11-29-caminhada-compartilhada-design.md`.

## Restrições globais
- Nada pessoal no repositório. Dados do perfil de X nunca aparecem na tela de quem continua "como X".
- Versão nova só com toque; subir `NUMERO`/`PUBLICADA` em `sw.js` (2.5).
- `npm test` inteiro verde antes de publicar.

## Foco da revisão
1. Caminhada recebida em andamento nunca é retomada como "minha" ao abrir o app (filtro por autor) — teste na Task 2.
2. Continuar duas vezes a mesma caminhada (ler o QR de novo) não cria duas continuações — teste na Task 2.
3. Posição deste celular longe (> 300 m) não oferece continuar — teste na Task 2.
4. Ranking não conta duas vezes quem continuou "como X" — teste na Task 3.
5. Pacote com caminhada em andamento de ~10 km cabe em ≤ 15 QRs — teste na Task 1.

### Task 1: Pacote leva a caminhada em andamento (afinada)
- `pacote.afinarRastro(compacto, minDist=10) -> compacto` (expande, mantém pontos a ≥ minDist do último mantido e sempre o último, compacta).
- `troca.meuPacote`: inclui a caminhada `emCurso` cujo `autor` = este celular, com `rastro` afinado.
- Testes (`testes/pacote.test.mjs`): afinar 3000 pontos a cada ~3 m dá ~900–1100 e mantém o último; pacote com 1 caminhada em andamento de 10 km + perfil ≤ 15 QRs.

### Task 2: Núcleo da continuação (`js/nucleo/continuar.js`)
- `candidato({caminhadas, eu, continuadas, minhaPos, agora}) -> {cam, posConferida, dist} | null`: a mais recente com `emCurso`, `autor !== eu`, id fora de `continuadas`, último ponto do rastro há < 2 h; com `minhaPos`, só se dist ≤ 300 m.
- `montarContinuacao({origem, eu, comoQuem, meuPerfil, agora, id}) -> cam`: nova caminhada com `autor: eu`, `continuacaoDe`, `origemAutor`, `comoQuem`, `pessoaDe` (eu ou origem.autor), `perfil` (meu ou o da origem), `pessoas` da origem, `estado` copiado da origem (aprendiz, paradasM, est, sentido, d, avisadas, chegou) sem `gps`, `trechos: []`, `paradas: []`, `rastro: []`, `emCurso: true`.
- Testes (`testes/continuar.test.mjs`): oferece a de outro autor e nunca a minha; não oferece a já continuada; longe não oferece; sem posição oferece com `posConferida:false`; velha (> 2 h) não; continuação copia o estado sem referência compartilhada e marca `pessoaDe` certo nos dois modos.

### Task 3: Grupo conta por `pessoaDe` e fecha a original continuada
- `resumoGrupo`: caminhada conta para `pessoaDe || autor`; caminhada `emCurso` entra se existir outra com `continuacaoDe` = id dela.
- Testes (`testes/grupo.test.mjs`): A gravou a ida e o celular de B continuou "como A" → A tem a distância das duas e B não ganha números por isso; continuando "como B", cada um tem a sua parte.

### Task 4: Interface
- `app.continuarCaminhada(origem)`: diálogos (continuar / tem certeza / encerrar a atual / como quem), cria a continuação, aplica o estado (sentido, d, aprendiz, paradas, cansaço, avisos), lembra em `config.continuadas`, mostra o rastro da original, liga o GPS.
- `troca.receber`: depois do resumo, chama o candidato e, se houver, `continuarCaminhada`.
- Retomar uma continuação recarrega o rastro da original para o mapa.
- Verificação no navegador com duas origens (A grava com `?sim=1`, manda; B recebe e continua).

### Task 5: Ajuda, bateria e versão
- Ajuda: modo avião com localização; Strava entre os apps da economia máxima; como passar a caminhada para outro celular.
- Mapa: guarda a projeção do rastro e só projeta os pontos novos (menos trabalho por quadro).
- `sw.js`: 2.5 e data.
