# Mapa da trilha v2: plano de construção

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** substituir `v1/` por um app web offline (na raiz do site). Ele traz a rota principal nova, alternativas, giro, GPS, previsão de chegada que aprende, rotas descobertas, perfil com histórico e troca de dados por QR ou arquivo, e revela o grupo e o ranking depois de uma troca.

**Arquitetura:** módulos ES nativos sem build, servidos pelo GitHub Pages. A lógica fica em funções puras em `js/nucleo/`, testadas com `node --test`. A interface fica em `js/ui/` e é testada no navegador. Os dados da trilha são gerados uma vez por `ferramentas/gerar-dados.mjs` a partir de `ferramentas/fontes/`. Um service worker guarda tudo para uso offline.

**Tecnologia:** JavaScript (ES2022), Canvas 2D, Geolocation, DeviceOrientation (absolute), Screen Wake Lock, BarcodeDetector, getUserMedia, CompressionStream, IndexedDB, Web Share. Node 22 (`node --test`) para os testes. Uma biblioteca de terceiros: geração de QR (`lean-qr`, MIT, copiada para `vendor/`). Só nas ferramentas de desenvolvimento: `geomagnetism` (npm), para a declinação.

**Projeto:** `docs/superpowers/specs/2026-11-28-mapa-trilha-design.md`. Fórmulas: `docs/pesquisa/ritmo-cansaco-esforco.md` (as seções citadas como "R§"), `docs/pesquisa/relevo-e-gps.md` ("G§") e `docs/pesquisa/navegador-e-qr.md` ("N§").

## Restrições globais

- Alvo: **Chrome do Android** (A30s, Android 11). O Brave é secundário: o app deve funcionar nele, mas sem exigir câmera, bússola nem compartilhamento. Firefox e iOS ficam fora.
- **Nada pessoal no repositório:** nem nomes reais, nem saúde, nem perfis, nem gravações. Antes de cada commit, rodar `git grep --cached -niE -f privado/busca-privacidade.txt`, que deve voltar vazio. `privado/` fica no `.gitignore`.
- Sem campo de saúde no perfil.
- Tudo funciona em modo avião depois da primeira abertura.
- Textos da interface em português do Brasil, curtos, sem jargão. Hora no formato `HH:MM`, pelo relógio do celular.
- Alvos de toque com ≥ 48 px. Contraste alto ao sol. Tema escuro por padrão.
- O ranking e os números de outra pessoa **não existem na interface** até que o pacote de outro autor seja importado.
- Cada número de outra pessoa diz se é **medido** (gravado no celular dela) ou **estimado**.
- Sem dependência de rede em tempo de execução: nada de CDN.
- O GPS para com a tela apagada (medido). O Wake Lock fica ligado enquanto o GPS estiver ligado e é pedido de novo no `visibilitychange`.

## Foco da revisão

1. **GPS ruim no começo** (30 m dentro de casa, sob árvore): não pode aparecer "fora da rota" falso nem salto de distância. O mapa espera um ponto com precisão ≤ 15 m e não avisa "fora" com precisão ≥ 60 m. Testes: Tarefa 4 (`filtro descarta até a primeira boa`) e Tarefa 5 (`fora da rota ignora precisão ruim`).
2. **Volta pelo mesmo caminho:** as curvas vêm na ordem inversa, com esquerda e direita trocadas, e a distância "falta" conta até o Início. Teste: Tarefa 5 (`volta inverte curvas e lados`).
3. **Tela bloqueada ou app em segundo plano e depois de volta:** o buraco no tempo não vira velocidade nem entra no aprendizado. Teste: Tarefa 4 (`buraco de tempo fecha o trecho`).
4. **Parada longa no caldeirão (almoço):** não estraga o ritmo aprendido nem a fração de parada. Teste: Tarefa 3 (`parada longa fica fora da fração`).
5. **Recarregar ou fechar o app no meio da trilha:** a gravação e o aprendizado continuam de onde estavam. Teste: Tarefa 10, passo de navegador (recarregar no meio da simulação e conferir a distância feita e o rastro).

---

## Estrutura de arquivos

```
index.html            app (substitui a página inicial; links para teste/ e v1/ vão para a Ajuda)
app.css
sw.js, manifest.json
js/nucleo/geo.js        projeção local, distância, rumo, reamostrar, ponto mais próximo
js/nucleo/relevo.js     altitude bilinear, suavização, declividade, subida com histerese
js/nucleo/rota.js       projeção na linha, próxima curva, sentido, fora da rota
js/nucleo/gps.js        filtro, Kalman, distância, paradas, trechos
js/nucleo/ritmo.js      curva base, faixas, aprendizado, cansaço, paradas, previsão com faixa
js/nucleo/esforco.js    LCDA, Minetti, Jackson, ranking
js/nucleo/descoberta.js trechos novos, junção ida/volta
js/nucleo/pacote.js     montar/juntar pacote, base45, partir em QRs
js/ui/armazem.js        IndexedDB (perfis, caminhadas, descobertas, config, aprendizado)
js/ui/mapa.js           desenho em canvas, gestos, giro
js/ui/app.js            ligação de tudo: barra, painel, avisos, GPS, simulação (?sim=1)
js/ui/telas.js          menu, perfil, caminhadas, descobertas, troca, grupo, ajuda, primeiro uso
vendor/lean-qr.mjs
dados/trilha.json, dados/relevo.json
ferramentas/gerar-dados.mjs
testes/*.test.mjs
```

---

### Task 1 (Tarefa 1): Gerador de dados da trilha

**Arquivos:**
- Criar: `ferramentas/gerar-dados.mjs`, `dados/trilha.json`, `dados/relevo.json`
- Teste: `testes/dados.test.mjs`

**Interfaces:**
- Consome: `ferramentas/fontes/{dados.json, road.json, osm.json, anadem.json}`. Em `dados.json`, `rotas[0]` é a A (9282 m), `rotas[1]` a B e `rotas[2]` a Rota 2 (1035 m); cada rota tem `pts [lat, lon, ele]` e `turns {d, lat, lon, ang, lado}`. `wps` tem os 4 pontos. `road.json` é uma lista de 212 nós `[lat, lon]`, e os índices 142–153 formam o trecho de cima. `anadem.json` é `{x0, y1, rx, ry, W, H, data[]}` em metros.
- Produz o `dados/trilha.json` (quem consome: Tarefas 5, 9 e 10):
  ```
  { versao, declinacao,             // graus, positivo = leste (WMM, lat -16.31, lon -41.76, data de hoje)
    origem: {lat0:-16.307, lon0:-41.757},
    principal: { pts: [[lat, lon, ele, d, G, piso]],   // passo ~10 m; G = declividade suavizada (fração); piso ∈ 'estrada'|'areia'|'fazenda'
                 curvas: [{id:'A1', d, lat, lon, lado:'esquerda'|'direita', ang}],
                 len },
    pontos: [{id:'inicio'|'porteira'|'pontoA'|'caldeirao', nome, lat, lon, d}],
    alternativas: [{id, nome, origem:'google'|'osm'|'antigo', pts:[[lat, lon]]}] }
  ```
  O `dados/relevo.json` tem a forma `{x0, y1, rx, ry, W, H, dm}`, em que `dm` é um Int16 em decímetros codificado em base64.

- [ ] **Passo 1: Escrever os testes que falham** (`testes/dados.test.mjs`, lendo os JSON gerados):
  - `principal.len` entre 10 350 e 10 450 (= 9282 − 191 + 289 + 1035, ±50).
  - O trecho da principal entre d = 3922 e d ≈ 4090 (Rota A depois da troca) fica a < 10 m dos nós 142–153 de `road.json`.
  - Os `pts` têm `d` estritamente crescente, e o passo entre pontos fica entre 5 e 15 m.
  - `pontos` em ordem `inicio < porteira < pontoA < caldeirao` em `d`; `caldeirao.d === len` (±1).
  - Existe pelo menos um trecho `piso:'fazenda'` (a travessia) e pelo menos 100 m de `piso:'areia'`.
  - As curvas vêm ordenadas por `d`, com ids `A1…An` contínuos. Nenhuma curva fica entre d = 3940 e d = 4460, exceto as das duas junções.
  - `alternativas` inclui a Rota 1 B, o trecho antigo da A9 (`origem:'antigo'`, entre 500 e 600 m) e pelo menos 20 vias OSM.
  - `|G| ≤ 0,40` em todos os pontos, e a soma das subidas positivas (histerese de 2 m) da principal fica entre 150 e 600 m.
  - `relevo.json` decodificado devolve 613,4 ± 0,1 m no canto (x0, y1).
- [ ] **Passo 2:** `node --test testes/dados.test.mjs` deve FALHAR (arquivos ausentes).
- [ ] **Passo 3: Implementar `ferramentas/gerar-dados.mjs`.** Montagem da principal:
  1. Rota A de 0 a 3922 m.
  2. Nós 142–153 da via, no sentido da rota.
  3. Rota A de 4478 m até o fim.
  4. Linha reta da porteira ao Ponto A, com `piso:'fazenda'`.
  5. Rota 2.

  O resto do gerador:
  - Reamostrar a cada 10 m. Altitude pelo ANADEM com interpolação bilinear. Suavizar a altitude com média móvel de 100 m; G = Δh/Δd numa base de 40 m.
  - `areia`: onde a principal fica a < 15 m de um `waterway=stream` do OSM por ≥ 100 m seguidos.
  - Curvas: manter as `turns` da A com d < 3922 e d > 4478 (essas com d − 191). Acrescentar uma curva em cada junção, calculando o lado pelo rumo de ±30 m em volta da junção (|ang| ≥ 25°). Acrescentar as curvas da Rota 2 (com d somado) e renumerar `A1…An`. Nos pontos (Porteira, Ponto A), sem curva.
  - Alternativas: rota B, o trecho antigo (A entre 3922 e 4478 m) e cada `way` do OSM com tag `highway` que não esteja a < 15 m da principal em mais de 80 % do comprimento.
  - Declinação com `geomagnetism` (`npm i --no-save geomagnetism` numa pasta de ferramentas; não fica no repositório), gravada como número.
  - `relevo.json`: Int16(round(m·10)) em base64.
- [ ] **Passo 4:** `node ferramentas/gerar-dados.mjs && node --test testes/dados.test.mjs` deve PASSAR.
- [ ] **Passo 5:** commit `"Dados da trilha v2: principal com a A9 por cima, alternativas, relevo ANADEM"`.

### Task 2 (Tarefa 2): Geometria e relevo (`geo.js`, `relevo.js`)

**Arquivos:** criar `js/nucleo/geo.js` e `js/nucleo/relevo.js`. Teste: `testes/geo.test.mjs`.

**Interfaces (produz):**
- `xy(lat, lon) -> [x, y]` em metros, com origem fixa (lat0 −16.307, lon0 −41.757; KX = 111320·cos(lat0), KY = 110574), e o inverso `ll(x, y) -> [lat, lon]`.
- `dist(a, b) -> m` e `rumo(a, b) -> graus 0–360`, com `a`/`b` = `[lat, lon]`.
- `reamostrar(pts, passo) -> pts` (por distância acumulada, interpolação linear).
- `maisProximo(linhaXY, cumD, p) -> {d, dist, i, t}` (ponto mais próximo num segmento).
- `criarRelevo(json) -> {alt(lat, lon) -> m | null}` (fora da grade dá `null`).
- `suavizar(vals, janela) -> vals`.
- `subidaHisterese(alts, h = 2) -> {sobe, desce}`.

- [ ] **Passo 1: testes**
  - `dist` entre Início e Caldeirão: 7120 ± 40 m (comparar com haversine).
  - `rumo` de (0,0) a (0,1) = 90 ± 0,5.
  - `reamostrar` de uma reta de 100 m com passo 10 dá 11 pontos.
  - `maisProximo` de um ponto a 30 m ao lado do meio de uma reta de 100 m dá `d` 50 ± 0,5 e `dist` 30 ± 0,5.
  - `alt` no canto da grade dá 613,4. Fora da grade dá `null`.
  - `subidaHisterese([0, 1, 0, 1, 0, 5, 3, 8])` dá `sobe` = 8 (os ±1 não contam).
- [ ] **Passo 2:** rodar e ver falhar. **Passo 3:** implementar. **Passo 4:** `node --test testes/geo.test.mjs` deve PASSAR. **Passo 5:** commit.

### Task 3 (Tarefa 3): Ritmo e previsão (`ritmo.js`)

**Arquivos:** criar `js/nucleo/ritmo.js`. Teste: `testes/ritmo.test.mjs`.

**Interfaces (produz):**
- `vBase(G) -> m/s`: Lorentz mediana de Campbell 2022 (R§1), com θ = atan(G) em graus e |θ| limitado a 30°.
  - `v = c/(π·b·(1+((θ−a)/b)²)) + d + e·θ`
  - a = −1,4579; b = 22,0787; c = 76,3271; d = 0,0525; e = −3,2002e-4.
- `faixa(G, piso) -> 'dforte'|'desc'|'plano'|'sub'|'sforte'|'areia'`:
  - `areia` quando `piso === 'areia'`;
  - senão os limites de −15 %, −5 %, +5 % e +15 %.
- `kPerfil(perfil) -> número`: `1 + 0,03·(cond − 3)`. Se não houver perfil, 1. O teto LCDA de R§2.4 fica de fora nesta versão (decisão: YAGNI até haver dados).
- `class Aprendiz`, com estado serializável.
  - `constructor({kPerfil, estado})` e `toJSON()`.
  - `observar({d, t, G, piso, Ecum, B})`: só trechos ≥ 50 m em movimento.
  - Usa o estimador de R§2.2:
    - somas `T_prev`, `T_obs` e `D` por faixa, mais as globais;
    - esquecimento com λ = 2^(−d/3000);
    - D0 = 350 para global, plano e desc; 300 para os outros;
    - σ0 = 0,15 / 0,20 / 0,25 e σ_obs = 0,20 / 0,25 / 0,30 por grupo, conforme a tabela de R§2.2.
  - `u(faixa) -> número`.
  - `varU(faixa) -> número`.
- `cansaco({Ecum, B}, {alfa = 0.005, beta = 0.002}) -> F`:
  - `F = exp(−α·Ecum)·exp(−β·B)`;
  - Ecum em km-esforço (km + subida/100);
  - B em metros: decai com τ = 240 s e soma Δh > 0 quando G > 0,10.
- `class Paradas`: `observarParada(seg)` e `observarMovimento(seg)`; `fracao() -> s`, com encolhimento para 0,20 (peso tempo/(tempo + 1800 s)). Paradas > 900 s ficam de fora.
- `prever({linha, dDe, dAte, sentido, aprendiz, estadoCansaco, paradas}) -> {tMov, t, tMin, tMax}`, em segundos.
  - Integrar trecho a trecho de 10 m: `v = vBase(G)·exp(u(faixa))·F`, com o Ecum e o B evoluindo ao longo do caminho que falta.
  - Faixa de incerteza como em R§5: σ_mod = 0,10; σ_canc = 0,5·α·E_rest; percentis 10/90 com ±1,28σ.
  - Paradas: assimétricas, de 0,5·s a 1,8·s.
  - No sentido `'volta'`, G troca de sinal.

- [ ] **Passo 1: testes**
  - `vBase(Math.tan(-1.53*Math.PI/180))` = 1,15 ± 0,01.
  - `vBase(0)` está entre 1,10 e 1,15.
  - `vBase(0.25)` < 0,7 e `vBase(-0.25)` < `vBase(0)`.
  - `faixa(0.2, 'estrada') === 'sforte'` e `faixa(0, 'areia') === 'areia'`.
  - Aprendiz sem dados: `u('plano') ≈ ln(kPerfil)`.
  - Depois de 1000 m no plano andados 20 % mais devagar que `vBase`, `exp(u('plano'))` fica entre 0,83 e 0,88 (encolhido, não 0,80).
  - **simulação com 10 caminhantes simultâneos (`dez caminhantes ida e volta`)** — pedido do dono. Cada um faz **ida e volta** na principal real (`trilha.json`), com 30–60 min parado no caldeirão e semente aleatória fixa. Os parâmetros verdadeiros são diferentes para cada um:
    - k por faixa entre 0,7 e 1,25, sorteado com correlação entre as faixas;
    - α entre 0 e 0,015 e β entre 0 e 0,004;
    - paradas curtas de 60–180 s, de 2 a 8 por sentido;
    - ruído de GPS de 4–15 m, passando pelo `FiltroGps` e pelo `Segmentador` (Tarefa 4).

    Os 10 rodam no mesmo laço de tempo, com um aprendiz por caminhante. A volta começa com o aprendizado da ida. Critérios:
    - o tempo real cai em [tMin, tMax] em ≥ 80 % das previsões, contando todos os caminhantes, depois de 3 km de cada sentido;
    - o erro mediano de `t` fica < 10 %;
    - nenhum caminhante passa de 25 % de erro mediano;
    - a volta erra menos que a ida para pelo menos 7 dos 10.

    Como a simulação usa a Tarefa 4, este teste fica em `testes/simulacao.test.mjs` e roda depois da Tarefa 4.
  - **`parada longa fica fora da fração`:** uma parada de 40 min não muda `fracao()` em mais de 0,01.
  - **ida e volta:** `prever` na volta usa −G. Uma linha só de subida, prevista em `'volta'`, sai mais rápida que em `'ida'`.
  - `toJSON` e `new Aprendiz({estado})` dão o mesmo `u`.
- [ ] **Passos 2–5:** falhar, implementar, passar (`node --test testes/ritmo.test.mjs`), commit.

Decisão: o reajuste de α/β depois da caminhada (R§3, regressão) fica para depois da trilha: antes dela não existe nenhuma gravação para ajustar. α e β usam os valores de partida.

### Task 4 (Tarefa 4): GPS: filtro, distância, paradas e trechos (`gps.js`)

**Arquivos:** criar `js/nucleo/gps.js`. Teste: `testes/gps.test.mjs`.

**Interfaces:**
- Consome: `geo.js`.
- Produz: `class FiltroGps`.
  - `push({lat, lon, acc, t}) -> {aceito: bool, p?: [lat, lon], motivo?}`.
  - Regras: descarta acc > 25; descarta tudo até aparecer acc ≤ 15; descarta salto > 3 m/s; Kalman com R = acc², q = 1,5 m/s.
  - `distancia` cresce só quando o ponto se afastou ≥ max(5, acc) do último somado.
- Produz também: `class Segmentador`.
  - Recebe pontos aceitos e emite eventos:
    - `{tipo:'mov', d, t, de, ate}` para trechos de movimento ≥ 50 m;
    - `{tipo:'parada', inicio, fim, dur}`, com raio max(15, 2·acc) e ≥ 60 s.
  - Um buraco > 30 s entre pontos fecha o trecho sem emitir movimento (o tempo não entra).

- [ ] **Passo 1: testes**
  - `filtro descarta até a primeira boa`: fixos com acc 30, 22, 18 e depois 12 → só o último é aceito.
  - O ruído de ±8 m em torno de um ponto parado por 5 min soma < 20 m de distância.
  - Uma reta de 1 km andada a 1,2 m/s com ruído de 5 m soma 1000 ± 40 m.
  - Ficar parado 3 min emite exatamente uma `parada` de 180 ± 10 s.
  - `buraco de tempo fecha o trecho`: um intervalo de 120 s sem fixo não gera `mov` com velocidade nesse intervalo.
- [ ] **Passos 2–5.**

### Task 5 (Tarefa 5): Rota: projeção, curvas, sentido e fora da rota (`rota.js`)

**Arquivos:** criar `js/nucleo/rota.js`. Teste: `testes/rota.test.mjs`.

**Interfaces:**
- Consome: `geo.js` e `trilha.json`.
- Produz:
  - `criarLinha(pts) -> {xy, cumD, len, G, piso}`.
  - `projetar(linha, p, dAnterior?) -> {d, dist}`: com `dAnterior`, prefere a solução a até 300 m dela. Isso evita pular para outra parte da linha onde ela se aproxima de si mesma.
  - `proximaCurva(curvas, d, sentido) -> {curva, falta} | null`: na volta, ordem inversa, `lado` trocado e distância medida a partir do Início.
  - `situacao({linha, alternativas, descobertas, p, acc, d}) -> {fora: bool, perto?: {tipo, id, nome}}`:
    - `fora` = dist > 40 e acc < 60;
    - `perto` = a alternativa ou descoberta mais próxima a < 25 m.

- [ ] **Passo 1: testes** (com o `trilha.json` real)
  - Um ponto da principal em d = 5000, deslocado 10 m, projeta em 5000 ± 15.
  - `volta inverte curvas e lados`: na volta, em d = len − 100, a próxima curva é a última da ida, com o lado trocado.
  - `fora da rota ignora precisão ruim`: dist 60 com acc 70 não dá `fora`.
  - Um ponto sobre o trecho antigo da A9 dá `fora` e `perto.tipo === 'alternativa'`.
  - Com `dAnterior` = 1000, um ponto equidistante de dois ramos fica perto de 1000.
- [ ] **Passos 2–5.**

### Task 6 (Tarefa 6): Esforço e ranking (`esforco.js`)

**Arquivos:** criar `js/nucleo/esforco.js`. Teste: `testes/esforco.test.mjs`.

**Interfaces (produz):**
- `lcda(S, G) -> W/kg` (R§6):
  `1,44 + 1,94·S^0,43 + 0,24·S⁴ + 34·S·G·(1 − 1,05^(1 − 1,1^(100G + 32)))`
- `minetti(G) -> J/(kg·m)`:
  `280,5G⁵ − 58,7G⁴ − 76,8G³ + 51,9G² + 19,6G + 2,5`
- `vo2max({idade, genero, peso, altura, cond}) -> ml/kg/min`:
  - Jackson 1990: `56,363 + 1,921·PAR − 0,381·idade − 0,754·IMC + 10,987·(genero === 'masculino' ? 1 : 0)`;
  - conversão de `cond` para PAR: 1→1, 2→2, 3→3, 4→5, 5→7.
- `energiaDeTrechos(trechos, massa) -> kJ`, onde cada trecho é `{d, t, G}` e usa LCDA. `energiaPorDistancia(trechos, massa) -> kJ` usa Minetti.
- `ranking(pessoas) -> [{autor, apelido, kJ, relativo, fonte:'medido'|'estimado', empateCom?:[]}]`:
  - ordem decrescente de `relativo`;
  - empate quando a diferença for < 15 %;
  - `relativo = Σ(t·M)/(P_max·t_total)`, com P_max = VO2máx·20,9/60.

- [ ] **Passo 1: testes**
  - `lcda(1.39, 0)` fica entre 3,0 e 3,6 W/kg.
  - `minetti(0)` = 2,5.
  - `minetti(0.3)` > `minetti(0)` > `minetti(-0.1)`.
  - `vo2max` de (30 anos, masculino, 70 kg, 175 cm, cond 3) fica entre 40 e 50.
  - No `ranking` de 3 pessoas com relativos 0,50, 0,45 e 0,30: a 1ª e a 2ª marcam empate; a 3ª vem por último.
  - Uma pessoa sem rastro próprio sai com `fonte: 'estimado'`.
  - **dez pessoas (`ranking de dez`):** 10 pessoas sintéticas com perfis variados e trechos da simulação dão ranking com 10 itens, ordenado, com empates simétricos (se A empata com B, B empata com A).
- [ ] **Passos 2–5.**

### Task 7 (Tarefa 7): Rotas descobertas (`descoberta.js`)

**Arquivos:** criar `js/nucleo/descoberta.js`. Teste: `testes/descoberta.test.mjs`.

**Interfaces:**
- Consome: `geo.js` e `rota.js`.
- Produz:
  - `class Detector`.
    - `push(p, distAoConhecido) -> evento | null`.
    - Abre um trecho quando `distAoConhecido` > 25 por ≥ 30 m seguidos. Fecha quando volta a < 15.
    - Emite `{tipo:'novo', pts}` ao fechar.
    - `fechar()` força o fim e emite o que estiver aberto, se tiver ≥ 30 m.
  - `juntar(a, b) -> {media: pts | null, separados: [pts]}` (G§B):
    - inverte `b` se as pontas estiverem trocadas;
    - reamostra os dois a cada 5 m;
    - emparelha pelo ponto mais próximo;
    - se p90 ≤ 15 e Fréchet discreto ≤ 25, faz a média ponderada por `passagens`;
    - todo trecho de ≥ 30 m seguidos com separação > 25 vai para `separados`.
  - Cada descoberta tem a forma `{id, nome, autor, criado, passagens, pts}`.

- [ ] **Passo 1: testes**
  - Um caminho de 200 m a 40 m da linha conhecida gera um evento `novo` com 180–220 m.
  - `juntar` de duas cópias com desvio de 5 m e sentidos opostos dá `media` não nula, com distância média < 3 m da original.
  - `juntar` com um pedaço de 60 m afastado 40 m dá `media` nula ou parcial, e `separados.length === 1`.
- [ ] **Passos 2–5.**

### Task 8 (Tarefa 8): Pacote de troca (`pacote.js`)

**Arquivos:** criar `js/nucleo/pacote.js`. Teste: `testes/pacote.test.mjs`.

**Interfaces:**
- Produz:
  - `montar({autor, perfis, caminhadas, descobertas, desde}) -> objeto`, que leva só os registros com `alterado > desde` e cada registro com `{id, autor, alterado}`.
  - `juntarNoLocal(local, recebido) -> {novo, contagem}`, por `id`; a versão mais recente (`alterado`) ganha; mantém `via` (o autor do pacote).
  - `async codificar(obj) -> string`: JSON → `CompressionStream('deflate-raw')` → base45.
  - `async decodificar(str) -> obj`.
  - `partir(str, tamanho = 600) -> ['TR1/3/<id>/...']` e `class Juntador`, com `add(parte) -> {faltam, completo?: string}`.
  - O pacote também vira arquivo `.txt` pela UI: o próprio texto codificado.
- [ ] **Passo 1: testes**
  - Ida e volta de `codificar`/`decodificar` com um objeto de 50 KB.
  - Base45 da RFC 9285: "AB" ↔ "BB8".
  - `partir` + `Juntador` fora de ordem e com repetidas completam.
  - `juntarNoLocal` mantém a edição mais recente e conta as novas.
  - **dez pacotes (`troca entre dez`):** 10 autores, cada um com perfil, 2 caminhadas (ida e volta, ~2000 pontos reamostrados) e 1 descoberta. Juntar os 10 pacotes em qualquer ordem dá o mesmo resultado; repassar um pacote que já chegou não duplica nada. Para cada pacote, registrar o número de QRs e conferir que fica ≤ 40.
- [ ] **Passos 2–5.** (O Node 22 tem `CompressionStream`.)

### Task 9 (Tarefa 9): Mapa em canvas com giro (`mapa.js`)

**Arquivos:** criar `js/ui/mapa.js`. Teste no navegador (Passo 4).

**Interfaces:**
- Consome: `geo.js` e `trilha.json`.
- Produz: `criarMapa(canvas, trilha) -> {setCamadas({descobertas, rastro, eu: {p, acc, rumo}}), setGiro(graus), centrar(p), seguir(bool), encaixar(), on('gesto', fn)}`.
  - Desenha: alternativas (cinza tracejado), principal (laranja, mais larga), trecho `fazenda` tracejado, descobertas (azul), rastro (vermelho fino), curvas (círculo com o id), pontos com nome, a seta do usuário com círculo de precisão e um indicador N.
  - Os rótulos ficam de pé com o mapa girado.
  - Gestos: arrastar, pinça para zoom, giro com dois dedos. Um toque no N volta ao norte.
- [ ] **Passo 1:** página de teste `testes/mapa.html` (não vai para o cache do app), com o mapa e botões de giro 0/45/90°.
- [ ] **Passo 2:** no painel de navegador: as linhas aparecem; com giro de 90°, o Caldeirão (a leste do Início) fica no topo; os rótulos legíveis; sem erros no console.
- [ ] **Passo 3:** commit.

### Task 10 (Tarefa 10): App: GPS, painel, previsão, giro, offline (M1 + M2)

**Arquivos:**
- Criar: `js/ui/armazem.js`, `js/ui/app.js`, `app.css`.
- Substituir: `index.html`, `sw.js`, `manifest.json` (raiz; o `start_url` e o escopo são `./`).
- Modificar: `teste/sw.js` (escopo próprio, sem mudança).

**Interfaces:**
- Consome todas as tarefas anteriores.
- `armazem.js`: `abrir() -> {get(loja, id), put(loja, obj), todos(loja), apagarTudo()}`. As lojas são `perfis`, `caminhadas`, `descobertas`, `config` e `aprendiz`. O rastro de uma caminhada em curso é salvo a cada ponto aceito (`caminhadas` com `emCurso: true`).
- O layout segue o projeto §6.1.
  - Barra: GPS, Seguir, Giro, Ida/Volta, ≡.
  - Painel: próxima curva e quanto falta, "Chegada HH:MM (HH:MM–HH:MM)", feito/falta, perfil do relevo.
- Giro: norte → rumo da caminhada (rumo do GPS com velocidade > 0,5 m/s, suavizado) → bússola (`deviceorientationabsolute`, `(360 − alpha + screen.orientation.angle) % 360 + declinacao`).
  - Sem leituras em 3 s: aviso "bússola indisponível neste navegador" e o modo volta para o rumo.
- Avisos:
  - curva a 60 m: faixa na tela + vibração [200, 100, 200], uma vez por curva;
  - fora da rota (com o nome da alternativa próxima, se houver);
  - sem GPS há > 30 s;
  - bateria ≤ 20 % (`getBattery`, se existir).
- Início da caminhada: perguntar "sozinho / em 2 / em 3" (fica na caminhada).
- O aprendiz começa pela última caminhada com o mesmo número de pessoas. Se não houver, pelo `kPerfil` do perfil do dono.
- Wake Lock enquanto o GPS estiver ligado, pedido de novo no `visibilitychange`.
- Simulação: `?sim=1` troca o GPS por um gerador que anda pela principal a 1,1 m/s, com ruído de 6 m, acelerado 20×. Serve para o teste no navegador e para o dono ver como funciona.
- `sw.js`: cache `trilha-v2-<n>`, com a lista explícita de arquivos. Cache primeiro; atualiza em segundo plano. Uma versão nova só assume depois do toque em "nova versão: usar", e nunca com uma caminhada em curso.
- Menu ≡ por enquanto: Ajuda (com links para `teste/`, `v1/` e o GPX) e "Apagar meus dados".

- [ ] **Passo 1:** implementar `armazem.js`, `app.js`, `index.html`, `app.css`, `sw.js` e `manifest.json`.
- [ ] **Passo 2: verificar no painel** com `http://127.0.0.1:8766/?sim=1`:
  - a previsão aparece e a faixa estreita ao longo do caminho;
  - os avisos de curva disparam na ordem certa;
  - Ida/Volta inverte;
  - os 3 modos de giro funcionam (a bússola cai para o rumo no computador);
  - **recarregar no meio** mantém a distância feita e o rastro;
  - offline: depois de carregar, `navigator.serviceWorker.controller` existe, e um fetch com a rede cortada pelo SW devolve o `index.html`;
  - console sem erros.
- [ ] **Passo 3:** `node --test testes/` inteiro deve passar.
- [ ] **Passo 4:** revisão de código (superpowers:requesting-code-review) das Tarefas 1–10; corrigir.
- [ ] **Passo 5:** conferir que não há dado pessoal, fazer commit e `git push`. Conferir no ar (`curl` 200 em `/`, `/sw.js` e `/dados/trilha.json`). **Avisar o dono: M1 + M2 no ar.**

### Task 11 (Tarefa 11): Perfil com histórico (M4)

**Arquivos:** criar `js/ui/telas.js` (só o perfil); modificar `js/ui/app.js` (menu).

**Interfaces:**
- O perfil é salvo como `{id, autor, versoes: [{em, apelido, nome, idade, genero, peso, altura, cond}], alterado}`.
- Salvar sempre acrescenta uma versão; nunca reescreve.
- O id do autor é gerado no primeiro uso (`crypto.randomUUID()`) e guardado em `config`.
- Os textos do condicionamento 1–5 vêm das frases da PA-R (R§6): 1 caminho às vezes; 2 até 1 h de atividade por semana; 3 mais de 1 h por semana; 4 corro ou treino toda semana; 5 treino pesado várias vezes por semana.
- Primeiro uso: assistente com localização, criação do perfil e, se existir `beforeinstallprompt`, "Instalar app".
- Ao criar o perfil, chamar `navigator.storage.persist()`.
- A caminhada guarda uma cópia da versão do perfil vigente.

- [ ] **Passo 1:** implementar.
- [ ] **Passo 2:** no painel: criar o perfil, editar e conferir o histórico com 2 versões datadas; recarregar e conferir que persiste.
- [ ] **Passo 3:** commit.

### Task 12 (Tarefa 12): Rotas descobertas na interface (M3)

**Arquivos:** modificar `js/ui/app.js` e `js/ui/telas.js`.

- O `Detector` roda a cada ponto aceito. Ao fechar um trecho, perguntar o nome (padrão "Descoberta N").
  - Se houver uma descoberta com que ele se junte (`juntar` com média não nula), atualizar essa, com `passagens + 1`.
  - As partes em `separados` viram descobertas novas.
- Tela "Rotas descobertas":
  - lista com o comprimento e as passagens de cada uma;
  - renomear;
  - "usar como travessia" se ligar porteira e Ponto A (< 40 m de cada um): a principal passa a usar a descoberta no lugar da reta, e o `len` é recalculado;
  - exportar GPX (`navigator.share` com `.gpx` e, se falhar, download).
- Importar GPX (Strava): o rastro entra como caminhada importada (ensina o aprendiz pelo `Segmentador`) e passa pelo `Detector`.
- [ ] **Passo 1:** implementar.
- [ ] **Passo 2:** no painel com `?sim=1&desvio=1`: o gerador sai 300 m da linha na fazenda; conferir que a descoberta é criada, aparece azul e, na volta simulada, é juntada (passagens = 2).
- [ ] **Passo 3:** commit.

### Task 13 (Tarefa 13): Troca de dados e grupo (M5)

**Arquivos:** criar `vendor/lean-qr.mjs` (de `npm pack lean-qr`, cópia do ESM com a licença MIT no topo); modificar `js/ui/telas.js` e `js/ui/app.js`.

- Tela "Trocar dados", com três opções:
  - **Mostrar meus dados:** QRs em ciclo de 400 ms, versão até 20, correção M, partes de `partir(…, 600)`.
  - **Ler dados de outro:** câmera traseira + `BarcodeDetector`, com progresso "3 de 7".
    - Sem `BarcodeDetector`: "use a opção por arquivo".
    - Câmera negada: explicar como liberar.
  - **Por arquivo:** `navigator.share` de `trilha-<apelido>.txt`; se falhar, download. Importar com `<input type=file>`.
- Depois de importar, `juntarNoLocal` e um resumo "chegaram: 1 perfil, 2 caminhadas, 1 descoberta".
- **Grupo:** o item de menu só existe se houver em `perfis` um registro com `autor` ≠ o meu.
  - Tela por pessoa: distância, tempo em movimento, paradas, ritmo por faixa, energia, com o selo medido/estimado.
  - "Juntos": minutos em que os rastros estavam a < 50 m.
  - Ranking (Tarefa 6) com a explicação curta "esforço em relação ao condicionamento; diferenças menores que 15 % = empate".
- [ ] **Passo 1:** implementar.
- [ ] **Passo 2:** no painel, em duas abas com perfis diferentes:
  - trocar por arquivo;
  - trocar por QR, com a imagem gerada lida numa terceira aba por `BarcodeDetector`, se o painel tiver; senão, pelo menos `decodificar(juntar(partes))` no console;
  - o menu Grupo aparece só depois da troca.
- [ ] **Passo 3:** revisão de código das Tarefas 11–13; corrigir; conferir que não há dado pessoal; commit; push; conferir no ar. **Avisar o dono.**

### Task 14 (Tarefa 14): Verificação final

- [ ] **Revisão final, um agente por tarefa** (pedido do dono): um revisor novo para cada uma das Tarefas 1–13, em paralelo, cada um com o projeto, o plano e só os arquivos da sua tarefa. Corrigir o que for confirmado.

- [ ] `node --test testes/` inteiro deve passar.
- [ ] No ar: abrir `/?sim=1`, percorrer a ida e a volta, e conferir os avisos e a previsão.
- [ ] Atualizar `README.md` (sem dados pessoais) com como usar e a sequência no celular: abrir no Chrome, instalar, perfil, modo avião, abrir pelo ícone.
- [ ] Mensagem ao dono com o roteiro de teste no celular hoje à noite:
  - instalar e abrir em modo avião;
  - `?sim=1` para ver funcionando;
  - liberar a localização;
  - uma volta curta na rua com o Strava junto;
  - trocar dados com um amigo por QR.
