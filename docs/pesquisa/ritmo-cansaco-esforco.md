# Ritmo, cansaço, paradas e esforço: a ciência por trás da previsão de chegada

Pesquisa feita em 2026-11-28 (UTC). Uso: calculadora de tempo até o destino que roda offline no navegador do celular (JavaScript puro). Caminhada rural de ~13 km (estrada de terra, leito de córrego arenoso, subida íngreme no fim). Elevação vem de um DEM de 30 m; posição vem do GPS do celular (sem barômetro, sem frequência cardíaca). Grupo de 2 ou 3 caminhantes, quase sempre com **um só celular gravando**.

Cada afirmação traz uma das marcas abaixo:

- **[lido]**: tirei da fonte citada. Na lista de fontes, no fim, digo se abri o texto ou só vi o resultado da busca.
- **[medido]**: calculei com um script nesta data (as contas estão na seção "Como refazer as contas").
- **[proposta]**: método ou número que eu recomendo, com o raciocínio. Ainda falta testar no campo.

Este documento não dá orientação médica. "Asma" aparece aqui só como um ajuste de ritmo ("costuma ir mais devagar em subida íngreme"), que o próprio caminhante marca no perfil.

---

## Resumo das recomendações

| Parte | Recomendação | Confiança |
|---|---|---|
| Velocidade × declividade (a priori) | Curva de Lorentz **mediana de Campbell, Dennison e Thompson (2022)**, ajustada em trilhas de caminhada reais (AllTrails) | boa para o caminhante "médio" dos EUA; os parâmetros pessoais corrigem o resto |
| Ajuste ao ritmo real | Multiplicador pessoal por faixa de declividade, em escala log, com **encolhimento bayesiano** para a faixa-mãe e esquecimento por distância | método padrão; os números de ruído são estimativas minhas |
| Cansaço | Termo único `α` por km-esforço acumulado, mais uma "dívida de subida" que se paga em poucos minutos; `α` aprendido **depois** da caminhada | **fraca**: quase não há dados publicados para caminhada leve de 3–4 h |
| Paradas | Parada = ficar num raio de ~15–20 m por ≥ 60 s; ETA = tempo em movimento × (1 + fração de parada aprendida) | boa para detectar; fraca para prever a duração |
| Incerteza | Faixa de 80 % calculada em escala log, juntando a incerteza do multiplicador, o erro do modelo e a das paradas | razoável |
| Esforço | Energia pela equação **LCDA** (Looney et al. 2019) × massa; esforço relativo = potência ÷ VO2máx estimado (Jackson et al. 1990) | ordem certa no grupo; números absolutos com erro de ±20–30 % |

---

## 1. Modelos de velocidade em função da declividade

Convenções: `θ` = ângulo em graus; `G = tan θ` = declividade decimal (subida/distância horizontal); `G% = 100·G`. Sinal negativo = descida.

### 1.1 Tobler (1993)

```
v [km/h] = 6 · exp(−3,5 · |G + 0,05|)          (na trilha)
v_fora_da_trilha = 0,6 · v
```

- Pico de 6 km/h (1,67 m/s) em G = −0,05 (−2,86°); no plano dá 5,04 km/h (1,40 m/s) [lido: Wikipedia; Campbell et al. 2019].
- Tobler ajustou a curva a isócronas agregadas de Imhof (1950), não a dados brutos, e não publicou medida de ajuste [lido: Campbell et al. 2019, citando Herzog 2010].
- Faixa: a fórmula vale para qualquer G, mas o pico em ponta superestima a velocidade perto do plano [lido: Campbell et al. 2019 e 2022].
- Num teste independente em 3 trilhas, errou o tempo total em média **+26 min** (Campbell et al. 2022, Tabela 2) [lido].

### 1.2 Naismith (1892) com as correções de Langmuir e Tranter

```
tempo [h] = distância [km] / 5  +  subida [m] / 600
```

Escrito como velocidade (Campbell et al. 2019, eq. 2; θ em graus): `v [m/s] = 1 / (0,72 + 6·tan θ)` para θ ≥ 0 [lido].

Correções de Langmuir (1984) para descida [lido: Wikipedia; Campbell et al. 2019]:

- descida suave (5° a 12°): **tirar** 10 min a cada 300 m de descida, ou `v = 1/(0,72 − 2·tan|θ|)`;
- descida forte (> 12°): **somar** 10 min a cada 300 m de descida, ou `v = 1/(0,72 + 2·tan|θ|)`;
- de −5° a 0° não há regra; o GRASS `r.walk` trata como plano [lido: Campbell et al. 2019, citando Irmischer e Clarke 2018].
- Grupo: Langmuir sugere 4 km/h + 1 h a cada 450 m de subida [lido: Wikipedia].

A versão de Langmuir dá um salto absurdo: 3,39 m/s a −12° e 0,87 m/s a −12,1° [lido: Campbell et al. 2019]. Não serve como curva contínua.

Correção de Tranter: ajusta pelo **condicionamento e pelo cansaço**. O condicionamento é o tempo para subir 1000 pés (~300 m) em ½ milha (800 m); uma tabela converte o tempo de Naismith no tempo corrigido. Exemplo: 9 h de Naismith, condicionamento 25 min → 11,5 h [lido: Wikipedia; a própria página avisa que essa seção não tem fonte]. Não achei a tabela original de Tranter.

Equivalência de Scarf (2007): distância equivalente = `x + 7,92·y` (x horizontal, y subida). Na prática, "1 m de subida vale ~8 m de plano" [lido: Wikipedia].

### 1.3 Irmischer e Clarke (2018)

GPS de 200 cadetes da Academia Militar dos EUA em terreno variado [lido: Campbell et al. 2019]. Curva gaussiana (G em decimal; o expoente usa G%):

```
na estrada/trilha:  v [m/s] = 0,11 + exp(−(100·G + 5)² / 1800)
fora da trilha:     v [m/s] = 0,11 + 0,67·exp(−(100·G + 2)² / 1800)
mulheres: multiplicar por 0,95
```

[lido: Campbell et al. 2019, eq. 8; pacote R `movecost`, que traz as versões masculina/feminina e dentro/fora da trilha]. Atenção: o `movecost` usa `abs(G)`, o que tira a assimetria entre subida e descida. Na fórmula original o sinal conta.

- Pico ~1,11 m/s em G = −0,05; 1,10 m/s no plano [medido].
- No teste de Campbell et al. (2022), a versão "estrada" errou +10 min em média; a "fora da trilha", +79 min [lido].

### 1.4 Campbell, Dennison, Butler e Page (2019)

Dados do Strava Metro: 29.928 pessoas, 421.247 atividades (caminhada, trote e corrida misturados), trilhas não pavimentadas perto de Salt Lake City, declividade de lidar de 2 m, segmentos ≥ 50 m, |θ| ≤ 30° [lido]. Ajustaram percentis de 1 a 99 com três formas; a de **Lorentz** foi a melhor (R² médio 0,958; erro absoluto médio 0,078 m/s) [lido]:

```
v [m/s] = c · 1 / (π·b·(1 + ((θ − a)/b)²))  +  d  +  e·θ        (θ em graus)
```

- `a` = declividade de maior velocidade (−1,4° a −4,0° conforme o percentil); `b` = largura; `c` = escala; `d` = piso; `e` = assimetria (sempre negativo: subir é um pouco mais lento que descer na mesma inclinação) [lido].
- Os coeficientes por percentil ficam no material suplementar, que **não abri**.
- Como o Strava mistura corrida, os próprios autores mostram que o caminhante típico do AllTrails ficou perto do **5º percentil** deles (tempo médio de 3,7 h na trilha Lake Blanche) [lido].

### 1.5 Campbell, Dennison e Thompson (2022): **a priori recomendado**

Só caminhada: 1999 trilhas de GPS do AllTrails, de 1955 pessoas, em 20 trilhas (Utah e Los Angeles); declividade de lidar; 39 modelos de percentil (2,5 a 97,5) por regressão quantílica não linear, com a mesma forma de Lorentz [lido]. Filtros [lido]:

- pontos a mais de 10 m da trilha: fora;
- intervalo entre pontos < 3 s ou > 30 s: fora (1–2 s dava velocidade ruidosa demais);
- velocidade < **0,2 m/s**: fora (parada e deriva do GPS);
- velocidade > 5 m/s: fora (corrida);
- |θ| > 30°: fora;
- pontos a mais de 2 desvios-padrão da média numa janela móvel de 2 min: fora. Ao todo saíram ~23 % dos pontos.

Coeficientes (Tabela A3, conferidos no PDF) [lido]:

| Percentil | a | b | c | d | e |
|---|---|---|---|---|---|
| 2,5 | −1,4190 | 19,1535 | 54,2746 | −0,0215 | 7,9526×10⁻⁴ |
| 25 | −1,6920 | 19,4639 | 60,8517 | 0,0799 | 4,2500×10⁻⁴ |
| **50** | **−1,4579** | **22,0787** | **76,3271** | **0,0525** | **−3,2002×10⁻⁴** |
| 75 | −1,2842 | 23,1097 | 75,7319 | 0,1852 | −1,0541×10⁻³ |

(O artigo traz todos os 39 percentis; copiei os quatro úteis aqui.)

- A mediana chega a **1,15 m/s em −1,53°** [lido; conferido: 1,153 m/s, medido].
- Teste independente em 3 trilhas (270, 150 e 90 min de mediana real): viés médio da mediana **−1,9 min**, contra +8,6 (Campbell 2019, 5º percentil), +10,3 (Irmischer-Clarke estrada), +26,3 (Tobler), +43,8 (Rees 2004) e +89,3 (Márquez-Pérez 2017) [lido, Tabela 2].
- Os percentis previram a variação do tempo total entre pessoas com ~9 % de erro relativo (rRMSE) [lido, Tabela 1].
- Os autores avisam: os dados reais mostram uma "prateleira" de velocidade quase constante entre −7° e +3°, que a Lorentz arredonda; por isso ela superestima um pouco no plano e subestima um pouco em rampas leves [lido].
- O tempo previsto é **só em movimento**; as paradas foram tiradas de propósito [lido].

### 1.6 Wood, Mackaness, Simpson e Armstrong (2023)

~20.000 trilhas do OpenStreetMap e do Hikr.org; depois dos filtros, 7.636 trilhas (~88.000 km) na Inglaterra e no País de Gales, com DTM de 5 m e lidar de 2 m para a vegetação [lido]. Modelo (φ = declividade do terreno em graus; θ = declividade do caminho em graus):

```
v [km/h] = exp(a + b·φ + c·θ + d·θ²)
estrada de terra: a = 1,580; b = −0,00389; c = −0,00965; d = −0,00248
estrada asfaltada: a = 1,580; b = −0,00389; c = −0,00726; d = −0,00218
```

[lido, Tabela 2]. Paradas > 30 s retiradas; micro-paradas < 30 s mantidas [lido]. Em trechos de 50 m o erro relativo médio foi 23,7 % (Tobler 26,2 %; Campbell 25,3 %), com R² de só 0,09. No tempo da rota inteira, **todos** os modelos erraram 13,5–15,5 % em média, porque os erros se compensam [lido].

Lição: escolher entre Tobler, Campbell e Wood muda pouco o erro da rota inteira. O que mais pesa é a **diferença entre pessoas e grupos**. Por isso o ajuste pessoal (Parte 2) importa mais que a curva.

### 1.7 Minetti et al. (2002): custo de energia da caminhada

Dez corredores de montanha de elite (VO2máx 68,9 ml·kg⁻¹·min⁻¹) em esteira de −0,45 a +0,45 [lido]. Polinômio do custo **mínimo** da caminhada (líquido, sem o repouso), por kg e por metro:

```
Cw(G) = 280,5·G⁵ − 58,7·G⁴ − 76,8·G³ + 51,9·G² + 19,6·G + 2,5     [J·kg⁻¹·m⁻¹], R² = 0,999
válido para −0,45 ≤ G ≤ +0,45
```

[lido: texto do artigo, seção Discussão]. Valores medidos no artigo: 1,64 J/kg/m no plano (a 1,0 m/s), mínimo de 0,81 em G = −0,10, 17,33 em +0,45 e 3,46 em −0,45 [lido]. O polinômio dá 2,5 no plano [medido], acima do 1,64 medido: serve para a forma da curva, não para o valor absoluto no plano. Acima de +0,15 e abaixo de −0,15 a eficiência fica constante (subida ~0,24) [lido]. Declividade ótima para trilha de montanha: 0,20–0,30 [lido].

Esse polinômio não dá velocidade. Serve para o **esforço** (Parte 6) e para entender por que a descida forte fica cara de novo.

### 1.8 Outros recentes (2019–2026) com GPS real

- **HikingTTE** (Asako et al. 2024): rede neural treinada em ~12.000 trilhas do Hikr.org (8538 após filtros, base pública no Kaggle). Usa uma Lorentz modificada para estimar a "capacidade" do caminhante a partir do trecho já andado. Sem personalização, os modelos clássicos erraram 28,6–30,5 % (MAPE) contra 15,6 % do modelo; com os primeiros 5 % da trilha conhecidos, 11,3 % [lido]. Mostra que **aprender com o começo da própria caminhada** é o que mais ajuda.
- **MOVE** (Medicina, 2025): 25 trilhas italianas em anel, 500 registros do Wikiloc (~10,9 km e ~629 m de subida em média). Komoot errou −49 ± 57 min, Outdooractive −69 ± 58 min, placas −30 ± 60 min; o MOVE, −0,3 ± 66 min [lido]. O MOVE estima o VO2máx (equação de Whaley), fixa a intensidade em 40–69 % do VO2máx conforme o risco e inverte uma equação de caminhada com rampa, limitando a velocidade entre 0,27 e 1,75 m/s [lido]. O desvio de ~±60 min mostra o tamanho da variação entre pessoas.
- **Modelo humano híbrido** (Dalland et al., IEEE EMBC 2025): diz modelar a dinâmica do cansaço e superar as fórmulas clássicas [só busca; não achei o texto].
- **Revisão de fórmulas de tempo de caminhada** (Cartography and GIS, 2023): mostra fórmulas lineares em distância, subida e descida ajustadas por pessoa [só busca].

### 1.9 Comparação numérica [medido]

Velocidade em m/s. "C50", "C25" etc. = percentis de Campbell 2022. Wood calculado com φ = |θ| (caminho na linha de maior declive).

| θ (°) | G | C2,5 | C25 | **C50** | C75 | Tobler | Irmischer-Clarke | Wood (terra) |
|---|---|---|---|---|---|---|---|---|
| −25 | −0,47 | 0,32 | 0,48 | 0,58 | 0,72 | 0,39 | 0,49 | 0,33 |
| −15 | −0,27 | 0,57 | 0,75 | 0,86 | 0,97 | 0,78 | 0,88 | 0,84 |
| −10 | −0,18 | 0,72 | 0,92 | 1,01 | 1,11 | 1,07 | 1,03 | 1,11 |
| −5 | −0,09 | 0,85 | 1,04 | 1,13 | 1,21 | 1,46 | 1,10 | 1,30 |
| 0 | 0 | 0,88 | 1,07 | 1,15 | 1,23 | 1,40 | 1,10 | 1,35 |
| 5 | 0,09 | 0,79 | 0,97 | 1,06 | 1,15 | 1,03 | 1,01 | 1,18 |
| 10 | 0,18 | 0,65 | 0,82 | 0,92 | 1,02 | 0,75 | 0,86 | 0,92 |
| 15 | 0,27 | 0,51 | 0,66 | 0,76 | 0,87 | 0,55 | 0,68 | 0,63 |
| 20 | 0,36 | 0,40 | 0,53 | 0,61 | 0,73 | 0,39 | 0,50 | 0,38 |
| 30 | 0,58 | 0,25 | 0,37 | 0,41 | 0,52 | 0,19 | 0,22 | 0,10 |

### 1.10 Qual usar como a priori, e por quê [proposta]

**Mediana de Campbell et al. 2022**, porque:

1. foi ajustada só em **caminhada**, com GPS de celular e relógio de gente comum, e testada em trilhas que ficaram fora do ajuste (viés de −2 min, o menor da comparação);
2. é **lisa** (sem a ponta de Tobler): a derivada existe em todo lugar e pequenos erros de declividade não fazem a velocidade saltar;
3. traz **percentis**, que dão de graça a incerteza do a priori (ver 2.2);
4. já tira as paradas com o mesmo limiar (0,2 m/s) que vou propor para detectá-las.

Cuidados:

- **Declividade do DEM de 30 m**: Campbell usou lidar de 1–2 m. Um DEM de 30 m alisa a subida curta e íngreme, que aparece menos inclinada do que é. O efeito: a curva prevê rápido demais na subida final. O ajuste pessoal da faixa "subida forte" (Parte 2) absorve esse viés, desde que a declividade venha **sempre do mesmo DEM**, na previsão e no aprendizado.
- **Superfície**: Campbell é trilha nos EUA; aqui é estrada de terra (talvez um pouco mais rápida) e areia (bem mais lenta: andar na areia gasta 2,1–2,7 vezes a energia do chão duro na mesma velocidade [lido: Lejeune et al. 1998]). Sugiro uma faixa separada para "areia" se o trecho estiver marcado no mapa.
- **Quem grava no AllTrails** tende a ser mais ativo que a média. O multiplicador pessoal corrige.
- **|θ| > 30°**: fora dos dados. Limitar θ a ±30° na conta.

Alternativa razoável: Wood et al. 2023 (tem termo próprio para estrada de terra), mas pede a declividade do terreno `φ`, além da do caminho, e não traz percentis.

---

## 2. Ajustar ao ritmo real do caminhante

### 2.1 Faixas de declividade [proposta]

| Faixa | Declividade do caminho (G%, do DEM, alisada em ≥ 50–100 m) |
|---|---|
| descida forte | < −15 % |
| descida | −15 % a −5 % |
| plano | −5 % a +5 % |
| subida | +5 % a +15 % |
| subida forte | > +15 % |
| (opcional) areia | trecho marcado como leito de córrego, qualquer declividade |

Os limites caem perto dos de Langmuir (5° ≈ 9 %, 12° ≈ 21 %) e da declividade crítica de Wood (~14–16°) [lido]. Trechos menores que 50 m não entram: com GPS de ±5 m e DEM de 30 m, a declividade de um trecho curto é quase só ruído. Campbell (2019) e Wood (2023) também usaram segmentos de ≥ 50 m [lido].

### 2.2 Método recomendado: multiplicador em escala log com encolhimento hierárquico [proposta]

Ideia: cada caminhante (ou o grupo que o celular grava) tem um multiplicador `k` sobre a curva a priori. `k = 1,2` quer dizer 20 % mais rápido que a mediana. Trabalhar com `u = ln k` deixa "duas vezes mais rápido" e "duas vezes mais lento" simétricos e torna a média gaussiana razoável.

**Passo 1: estatística suficiente por faixa.** Para cada trecho `j` em movimento (sem parada, ≥ 50 m) com distância `d_j`, tempo observado `t_j` e velocidade a priori `v0_j = v_C50(θ_j)`:

```
T_prev[b] += d_j / v0_j        (tempo que a curva previa)
T_obs[b]  += t_j               (tempo real)
D[b]      += d_j               (metros de dados na faixa b)
```

Estimador bruto da faixa (razão de tempos; é robusto e pondera por distância):

```
k̂_b = T_prev[b] / T_obs[b]
```

**Passo 2: encolhimento para a faixa-mãe.** A mãe de cada faixa é o multiplicador **global** (todas as faixas juntas, com a mesma razão), e a mãe do global é o **a priori do perfil** `k_perfil` (2.4):

```
u_global = w_g · ln(k̂_global) + (1 − w_g) · ln(k_perfil)
u_b      = w_b · ln(k̂_b)      + (1 − w_b) · u_global
peso:  w = D / (D + D0)
```

Isso é a média posterior de um modelo normal-normal. Se cada pedaço de `L` metros dá uma medida de `ln k` com desvio `σ_obs`, e o a priori tem desvio `σ0`, então `D0 = L · σ_obs² / σ0²`.

Valores iniciais:

| | σ0 (entre pessoas) | σ_obs (por 200 m) | D0 = 200·σ_obs²/σ0² |
|---|---|---|---|
| global, plano, descida | 0,15 | 0,20 | ~350 m |
| subida, descida forte | 0,20 | 0,25 | ~300 m |
| subida forte, areia | 0,25 | 0,30 | ~300 m |

De onde vêm: nos percentis de Campbell 2022, `ln(p75/p25)/1,349` dá 0,10 no plano, 0,14–0,16 a ±10° e 0,23–0,25 a ±20° [medido]. Isso inclui a variação dentro da própria pessoa, mas a população dali é mais homogênea que a nossa. Arredondei para cima. O `σ_obs` saiu do erro de ~25–30 % por trecho de 50 m em Wood et al. [lido], diluído para 200 m. **São estimativas minhas**: ajustar depois de algumas gravações (ver 2.5).

Leitura prática: com ~300–350 m de dados a faixa fica com metade do próprio dado e metade da mãe; com 1 km, ~75 % do próprio dado; com 3 km, ~90 %.

Variância a posteriori (serve para a faixa de incerteza, Parte 5):

```
var(u_b) ≈ 1 / (1/σ0_b² + D[b]/(L·σ_obs_b²))
```

**Passo 3: esquecimento (média móvel exponencial por distância).** Para o ritmo poder mudar ao longo do dia, desconte as somas antes de juntar cada trecho novo:

```
λ = 2^(−d_j / H)        com meia-vida H = 3 km
T_prev[b] = λ·T_prev[b] + d_j/v0_j
T_obs[b]  = λ·T_obs[b]  + t_j
D[b]      = λ·D[b]      + d_j
```

Desconte todas as faixas com o mesmo `λ` (o que conta é a distância andada, não a faixa). Com H = 3 km, o que se andou há 6 km pesa 25 %. Numa caminhada de 13 km isso pouco muda; o esquecimento importa mais no cansaço (Parte 3), que é tratado à parte para não ser contado duas vezes. Se usar o modelo de cansaço da Parte 3, divida `v0_j` pelo fator de cansaço daquele momento antes de somar.

**Passo 4: prever o resto.** Para cada trecho futuro `i`:

```
v_i = v_C50(θ_i) · exp(u_{faixa(i)}) · F_cansaço(i)
T_mov_restante = Σ d_i / v_i
```

### 2.3 Por que não EWMA puro nem multiplicador global só

- EWMA da velocidade bruta por ponto mistura declividade com ritmo e oscila a cada subida. Aplicado às **somas** (passo 3) funciona bem.
- Um multiplicador global só ignora que o caminhante pode ser rápido no plano e lento na subida forte (asma, joelho, peso da mochila). As faixas resolvem isso, e o encolhimento evita que 80 m de subida forte decidam tudo.
- Filtro de Kalman: dá o mesmo resultado que o passo 2 com mais código.

### 2.4 A priori do perfil (antes de haver dados) [proposta]

No **plano**, a velocidade preferida depende mais da mecânica da passada que do fôlego (andar a 1,15 m/s usa só 23–38 % do VO2máx de quem tem VO2máx entre 30 e 50 [medido, com a equação LCDA da Parte 6]). Na **subida forte**, o fôlego limita. Por isso:

```
v_perfil(θ) = min( v_C50(θ) · k_plano ,  v_teto(θ) )
k_plano = 1 + 0,03 · (condicionamento − 3)          condicionamento de 1 a 5
v_teto(θ) = velocidade S que resolve  M_LCDA(S, G) = f · P_max
P_max [W/kg] = VO2máx [ml·kg⁻¹·min⁻¹] · 20,9 / 60
f = 0,70 (fração sustentável); f_subida_forte = 0,60 se o perfil marcar "vai mais devagar em subida íngreme"
```

- `VO2máx` vem de Jackson et al. 1990 (Parte 6.2).
- 20,9 kJ por litro de O2 foi o equivalente usado por Minetti et al. 2002 [lido].
- `f`: o MOVE usa 40–69 % do VO2máx para a caminhada inteira [lido]; subidas curtas costumam passar disso, por isso 0,70. É um **palpite**. O teto quase não age no plano e na descida.
- Resultado [medido], com f = 0,70: o teto fica abaixo da mediana de Campbell a partir de G ≈ 0,15 para VO2máx 30 (0,80 m/s contra 0,96), a partir de G ≈ 0,25 para VO2máx 40 (0,76 contra 0,79) e não age até G = 0,30 para VO2máx 50.
- O ajuste da asma é só isto: um teto um pouco mais baixo na faixa "subida forte". Os dados da própria caminhada corrigem rápido (D0 ~ 300 m).

`k_perfil` usado no passo 2 é a razão média `v_perfil/v_C50` sobre a rota planejada, por faixa.

### 2.5 Quando confiar numa faixa

- Abaixo de ~150 m de dados: mostrar a previsão, mas avisar que ainda está "aprendendo o seu ritmo" (w < 0,3).
- 300–500 m: metade dado, metade a priori.
- ≥ 1 km: confiável para aquela faixa.

O HikingTTE melhorou bem com só 5 % da trilha e ficou estável com 10–30 % [lido]. Numa trilha de 13 km, isso dá 0,7–4 km, coerente com os números acima.

Depois de algumas caminhadas gravadas, reestime `σ0` e `σ_obs` com as próprias gravações: `σ_obs` = desvio de `ln(k)` entre pedaços de 200 m da mesma pessoa e faixa; `σ0` = desvio do `ln(k)` final entre pessoas e caminhadas.

### 2.6 Um celular para o grupo

- O que o celular grava é o **ritmo do grupo** (geralmente o do mais lento, mais as esperas). Para o tempo de chegada isso é o que interessa: use o `k` aprendido da gravação do grupo.
- Quem não tem celular gravando fica só com `k_perfil`. Ao final, dá para guardar o `k` do grupo como observação **fraca** de cada membro: como só sabemos que ninguém foi mais rápido que o grupo, trate-a como limite inferior, não como medida.
- Se dois celulares gravarem, cada um aprende o seu `k`; o ETA do grupo usa o menor.

---

## 3. Cansaço

### 3.1 O que achei de dados

- **Caminhada recreativa de 3–4 h: quase nada publicado.** As curvas de velocidade × declividade grandes (Campbell, Wood) não modelam cansaço [lido: Wood et al. diz isso; Campbell 2022 tira as paradas e cita a "recarga" que o descanso dá]. O HikingTTE e o modelo híbrido de 2025 dizem incluir o cansaço, mas dentro de uma rede neural ou sem texto aberto, sem parâmetro reutilizável [lido / só busca].
- **Tranter** é a única regra clássica com cansaço: no exemplo da Wikipedia, 9 h de Naismith viram 11,5 h para condicionamento médio (+28 %) [lido, fonte fraca]. A tabela mistura condicionamento e cansaço, e o efeito cresce com a duração.
- **Ultramaratonas de montanha** (corrida, não caminhada): numa prova de 173 km com 15 corredores com GPS, a velocidade caiu no plano, na subida e na descida; no plano a maior parte da queda veio entre 5 % e 50 % da distância [lido: Kerhervé et al. 2016]. Numa prova de 106 km (~18 h), a velocidade caiu até 70–90 % da distância e **subiu nos últimos 10 %** [lido: Kerhervé et al. 2015]. Em vencedores de uma prova de 161 km, queda de ~5,6 % depois de 4 h 30 [só busca].
- **Previsão ao vivo em trail running** (947 corredores, Espanha): estimaram o tempo total usando só o primeiro terço da prova, com ritmo de subida e descida, variabilidade do ritmo e colocação nos postos (R² > 0,95) [lido: Gutiérrez et al. 2025]. Usam o "fator de dificuldade" da ITRA: km-esforço = distância (km) + subida (m)/100 [lido].
- **Recuperação depois de esforço forte**: o modelo W′bal (Skiba), do ciclismo, trata a capacidade acima do limiar como um reservatório que esvazia no esforço e enche de novo com constante de tempo `τ`. A fórmula citada é `τ = 546·e^(−0,01·D_CP) + 316` s (D_CP = quanto se está abaixo da potência crítica) [só busca; não abri o artigo original]. Para caminhada não achei adaptação publicada.

Conclusão honesta: para uma caminhada de ~13 km (~3–3,5 h em movimento), o cansaço deve ser **pequeno perto da diferença entre pessoas e das paradas**. Em grande parte ele aparece como **mais paradas e paradas mais longas**, sobretudo depois da subida, e não como passo mais lento. O modelo abaixo é simples de propósito e começa quase desligado.

### 3.2 Modelo recomendado [proposta]

```
F_cansaço(t) = exp(−α · E_cum(t)) · exp(−β · B(t))

E_cum = Σ (d_h[km] + subida[m]/100)              km-esforço acumulado (ITRA)
B(t)  = "dívida de subida" (m de subida recente):
        a cada trecho:  B ← B·exp(−Δt/τ) + max(0, Δh) · [G > 0,10]
```

- `α` (lentidão de fundo): **0,005 por km-esforço** como a priori, com desvio 0,005 (pode ser 0). Para 13 km com ~300 m de subida (~16 km-esforço), isso dá ~8 % mais lento no fim. É um palpite: fica entre o "quase nada" das ultras nas primeiras horas e os +28 % de Tranter para dias longos.
- `B`, `β`, `τ` (recuperação curta): logo depois de uma subida forte, o caminhante anda mais devagar por alguns minutos ou para. A priori `τ = 4 min` e `β = 0,002 por m` (100 m de subida recente → ~18 % mais lento, caindo à metade em ~3 min). **Palpite**, inspirado no W′bal. Na previsão do futuro, B volta a zero depois de ~3τ; ele serve mais para **não** aprender errado (não confundir a lentidão de logo após a subida com ritmo de plano lento).

### 3.3 Como aprender com uma gravação [proposta]

Durante a caminhada, use os valores guardados (ou o a priori). Depois de terminada, ajuste com a gravação inteira, já sem as paradas:

1. Para cada trecho de ≥ 200 m em movimento, resíduo `r_j = ln(v_obs_j) − ln(v_C50(θ_j)) − u_{faixa(j)}`.
2. Regressão ponderada por distância: `r_j ≈ −α·E_cum_j − β·B_j` (mínimos quadrados com penalidade que puxa `α` e `β` para o a priori; com `λ_α = σ_obs²/σ_α²`).
3. Ajuste `u_b` e `α` juntos (duas ou três voltas alternando) porque se confundem: se a subida forte vem no fim, "lento na subida" e "cansado" parecem a mesma coisa. Com uma gravação só, **confie pouco em `α`** e guarde a média entre caminhadas.
4. `τ`: teste 2, 4 e 8 min e fique com o que der menor erro. Uma gravação só não determina `τ` bem.

---

## 4. Paradas

### 4.1 Como detectar pelo GPS

O que a literatura usa:

| Fonte | Regra |
|---|---|
| Campbell et al. 2022 | velocidade < 0,2 m/s = parada (houve um pico no histograma nesse valor); intervalo de pontos entre 3 e 30 s [lido] |
| HikingTTE 2024 | < 0,2 m/s = pausa; > 5 m/s = não é caminhada [lido] |
| Wood et al. 2023 | algoritmo próprio; pausas > 30 s retiradas, < 30 s mantidas no ritmo [lido] |
| Strava (blog de engenharia) | tempo abaixo de um limiar de velocidade por mais de 15 s vira "descanso" [só busca; a página deu 403] |

Por que velocidade instantânea sozinha engana: parado, o GPS do celular "passeia" alguns metros (precisão típica de 4,9 m em céu aberto, pior perto de árvores e barrancos [lido: gps.gov]). Isso cria distância falsa e velocidade falsa de 0,2–0,5 m/s. Gravar a mesma trilha em quatro aparelhos deu de 16,4 a 18,6 milhas [lido: blog do CalTopo].

Regra recomendada [proposta]:

```
R = max(15 m, 2 × precisão informada pelo navegador)       (coords.accuracy)
Entra em PARADA quando todos os pontos dos últimos 60 s
  cabem num círculo de raio R em torno do centroide deles.
Sai da PARADA quando um ponto fica a mais de R do centroide
  e o seguinte confirma (dois pontos seguidos fora).
Pausas < 60 s: não são parada; ficam no ritmo (como em Wood).
Pontos com accuracy > 30 m: ignorar na detecção.
Durante a parada: não somar distância (evita a "distância fantasma").
```

Com GPS a cada ~5 s, isso equivale a velocidade média < ~0,25 m/s em 60 s, perto do limiar de 0,2 m/s de Campbell. Andar devagar mesmo (0,3 m/s numa subida muito íngreme) sai do círculo de 15 m em ~50 s, então não vira parada falsa. Se der, use o acelerômetro (DeviceMotion) como desempate, mas no navegador com tela apagada ele costuma parar de chegar.

### 4.2 Como a previsão deve tratar as paradas [proposta]

Separar sempre: **tempo em movimento** (vem do modelo de velocidade) e **tempo parado**.

```
s = tempo parado / tempo em movimento           (razão de parada)
ETA = agora + T_mov_restante · (1 + s_prev)
```

- Aprender `s` na caminhada atual com encolhimento: `s_prev = (Σ parado + s0·M0) / (Σ movimento + M0)`, com `s0 = 0,20` e `M0 = 45 min` (o a priori vale como 45 min de observação).
- `s0 = 0,20` (12 min parado por hora andando) é **palpite**: não achei número publicado de fração de parada em caminhada de lazer. Campbell e Wood tiram as paradas justamente porque variam demais [lido].
- **Paradas longas** (> 15 min, ex.: almoço, banho de rio) entram à parte: não alimentam `s` e, se o grupo planejou, viram um item fixo ("+30 min no córrego").
- Enquanto o grupo está parado, a hora de chegada anda para frente minuto a minuto. Mostrar "parado há 6 min" ajuda a entender por que ela mudou.
- Depois de subida forte, a chance de parar cresce. Se houver dados de várias caminhadas, separe `s` em "logo após subida" e "resto".
- No fim da trilha o ritmo pode subir (nas ultras, a velocidade subiu nos últimos 10 % [lido]). Não modelar; só não estranhar.

---

## 5. Incerteza do ETA [proposta]

Mostrar uma faixa como "1h10–1h25", calculada em escala log:

```
σ_mov² = var(u)_ponderada  +  σ_mod² · (D_restante / D_total)  +  σ_canc²
  var(u)_ponderada = Σ_b (fração do tempo restante na faixa b)² · var(u_b)      (2.2)
                     (as faixas compartilham a mãe; somar os desvios em vez das variâncias é a opção conservadora)
  σ_mod = 0,10          erro do modelo por rota (Wood: 13,5–15,5 % na rota inteira; HikingTTE: ~11 % com personalização)
  σ_canc = 0,5 · α · E_rest   (incerteza do cansaço no trecho que falta)

T_mov_baixo = T_mov · exp(−1,28·σ_mov)          (percentil 10)
T_mov_alto  = T_mov · exp(+1,28·σ_mov)          (percentil 90)

Paradas: s_baixo = 0,5·s_prev ; s_alto = 1,8·s_prev  (assimétrico: parada pode ser bem mais longa, quase nunca bem mais curta)

ETA_baixo = agora + T_mov_baixo · (1 + s_baixo)
ETA_alto  = agora + T_mov_alto  · (1 + s_alto)
```

- Arredondar as pontas para 5 min. Mostrar a hora do relógio ("chegada entre 16:40 e 17:05") além da duração.
- No começo, antes de haver dados, `var(u)` é a do a priori (σ0 ≈ 0,15–0,25) e a faixa fica larga, perto de ±25 %. Isso é honesto: o MOVE e o Komoot erraram ±60 min (1 desvio-padrão) em trilhas de ~11 km [lido].
- Teste de calibração: ao longo de várias caminhadas, a chegada real deve cair dentro da faixa ~80 % das vezes. Se cair menos, aumentar `σ_mod`; se cair sempre, diminuir.

---

## 6. Escore de esforço por pessoa ("quem fez mais esforço")

### 6.1 Energia gasta (absoluta)

Duas equações abertas e conferidas:

**(a) LCDA, Looney et al. 2019** (militares saudáveis; velocidade até 1,96 m/s; rampa de −40 % a +45 %) [lido]:

```
M [W/kg] = 1,44 + 1,94·S^0,43 + 0,24·S⁴  +  34 · S · G · (1 − 1,05^(1 − 1,1^(100·G + 32)))
S = velocidade [m/s]; G = declividade decimal
```

Fontes da forma: o termo de nível (1,44 + 1,94·S^0,43 + 0,24·S⁴) é a meta-regressão de Looney et al. (48 estudos; viés 0,01 ± 0,33 W/kg; para S < 2 m/s) [lido: resumo]. O expoente 0,43 veio truncado nos resumos; conferi indiretamente: com ele, o mínimo de custo por metro fica em 1,39 m/s, exatamente a "velocidade econômica" que o artigo informa [medido]. O termo de rampa veio do artigo de 2021 (Looney et al., mochila militar, PMC8919998), que o reproduz como `34·S·G·(1 − 1,05^(1−1,1^(100G+32)))` com G decimal [lido, texto com caracteres embaralhados; conferi que o valor tem a ordem física certa: dá 6,8 W/kg a mais em G = 0,20 e 1 m/s, o que equivale a eficiência de ~0,29 para subir 0,2 m/s; Minetti mediu 0,22–0,24 em atletas, mesma ordem de grandeza (medido). Com coeficiente 3,4 o valor seria 10 vezes pequeno demais]. No teste com rampa: viés 0,09 ± 0,40 W/kg [lido]. Com mochila, ver o artigo de 2021 (divide pelo termo de carga).

**(b) Minetti et al. 2002** (custo líquido mínimo por metro, Parte 1.7). Não depende da velocidade.

**(c) Pandolf et al. 1977**: `M [W] = 1,5·W + 2,0·(W+L)·(L/W)² + η·(W+L)·(1,5·V² + 0,35·V·G%)` (W = massa, L = carga, η = fator de terreno) [lido: documentação do `movecost`]. Em testes recentes, Pandolf subestimou o gasto (viés −0,44 W/kg) [lido: Looney et al. 2021]. Não recomendo.

Recomendação [proposta]: **LCDA quando houver a gravação do próprio caminhante** (tem a velocidade real), Minetti quando só houver a rota.

```
Com gravação (trechos em movimento j):
  E_j [J] = M(S_j, G_j) · massa · t_j
  E_total_kcal = Σ E_j / 4184                      (bruto, inclui o metabolismo de pé)
  E_liq_kcal  = Σ (M_j − 1,44) · massa · t_j / 4184   (só o "custo de andar")
  Na areia: multiplicar o termo de andar por ~2 (Lejeune: 2,1–2,7×) [lido; o fator exato varia com a areia]

Sem gravação (só a rota):
  E_liq [J] = massa · Σ Cw(G_i) · d_i              (d_i = distância inclinada; G limitado a ±0,45)
```

Exemplo [medido], 70 kg, 13 km planos a 1,15 m/s (3,1 h): LCDA bruto 741 kcal, líquido 469 kcal; Minetti líquido 544 kcal pelo polinômio (357 kcal com o 1,64 medido no plano). A diferença entre métodos (~±25 %) é o tamanho real da incerteza.

Massa: usar peso corporal + mochila (aproximação; o LCDA com mochila é mais correto para cargas grandes).

### 6.2 VO2máx estimado sem teste (para o esforço relativo)

**Jackson et al. 1990**, modelo com IMC [lido: resumo do artigo no Europe PMC; coeficientes em fontes secundárias, Topend Sports e resultado de busca, que batem entre si]:

```
VO2máx [ml·kg⁻¹·min⁻¹] = 56,363 + 1,921·PA_R − 0,381·idade − 0,754·IMC + 10,987·(homem = 1, mulher = 0)
IMC = peso [kg] / altura [m]²
```

- Amostra: 2009 pessoas, **só 9,7 % mulheres**; erro padrão 5,6 ml·kg⁻¹·min⁻¹ (R = 0,78) [lido]. Em 165 mulheres, o mesmo modelo errou 6,9 [lido: validação de 1996]. Para um VO2máx de 35, isso é ±16–20 % (1 desvio-padrão).
- Houve superestimação numa população de indianos asiáticos [só busca]. **Não achei validação em brasileiros.**
- A escala PA-R vai de 0 a 7 [lido: Topend Sports]: 0 evita esforço; 1 caminha por lazer, usa escada; 2: 10–60 min de atividade por semana; 3: mais de 1 h por semana; 4: corre < 1,6 km ou 30 min por semana; 5: corre 1,6–8 km ou 30–60 min por semana; 6: corre 8–16 km ou 1–3 h por semana; 7: corre > 16 km ou > 3 h por semana.
- O perfil tem condicionamento de 1 a 5. Melhor: perguntar com as frases da PA-R. Se ficar 1–5, conversão sugerida [proposta]: 1→1, 2→2, 3→3, 4→5, 5→7.

### 6.3 Esforço relativo e o ranking [proposta]

```
P_max [W/kg] = VO2máx · 20,9 / 60
I_j = M_j / P_max                          intensidade relativa no trecho (fração do VO2máx)
Esforço = Σ I_j · t_j [min]                "minutos-equivalentes a 100 % do VO2máx"
Mostrar também: I_média e I_pico (na subida forte, média de 5 min)
```

- Ranking "mais → menos esforço" por `Esforço`. Ao lado, mostrar as kcal (absolutas), que contam outra história: quem pesa mais gasta mais energia, mas não necessariamente se esforça mais.
- Exemplo [medido]: andar no plano a 1,15 m/s é ~38 % do VO2máx de quem tem 30, ~28 % de quem tem 40 e ~23 % de quem tem 50.
- Inspiração: o TRIMP de Banister pesa mais a intensidade alta, mas usa frequência cardíaca, que não temos. Se quiser pesar mais as subidas, use `Σ t_j · I_j · exp(1,9·I_j)`, mas aí o número fica menos explicável. Não recomendo de início.

### 6.4 Com e sem a gravação do próprio caminhante [proposta]

| Situação | Como calcular | O que dizer na tela |
|---|---|---|
| Caminhante com o próprio celular gravando | LCDA com velocidade e declividade dele, trecho a trecho, só em movimento | "Calculado com o seu trajeto." |
| Andou junto com quem gravou (caso comum) | LCDA com a gravação do grupo; muda só a massa (kcal) e o VO2máx (esforço relativo) | "Estimado com o trajeto do grupo; o seu ritmo não foi medido." |
| Andou separado e sem gravação | Minetti × massa × distância da rota (sem velocidade); esforço relativo não calculado | "Estimativa grosseira pela rota; sem dados de ritmo." |

Cuidados para pôr na tela, em linguagem simples:

- É **estimativa**: a energia erra uns ±20–30 %; o VO2máx estimado erra uns ±15–20 % por pessoa. Diferenças pequenas no ranking (< 15 %) são empate.
- Quando todos andam juntos, o ranking sai quase só do perfil (peso e VO2máx estimado). O GPS só desempata se alguém andou mais (foi e voltou buscando alguém) ou em ritmo diferente.
- As equações vêm de adultos saudáveis (militares, atletas). Não valem para avaliar saúde, e o app não deve dizer nada sobre saúde.

---

## 7. O que continua incerto

1. **Cansaço em caminhada leve de 3–4 h**: não achei modelo publicado com parâmetros. Os valores de `α`, `β` e `τ` são palpites, para aprender com as próprias gravações.
2. **Fração de parada** de grupos de lazer: sem número publicado. `s0 = 0,20` é palpite.
3. **Ruídos `σ0` e `σ_obs`** do encolhimento: saíram de dados dos EUA e do Reino Unido e de contas minhas; precisam de recalibragem.
4. **DEM de 30 m na subida curta**: vai parecer menos íngreme do que é; o multiplicador da faixa compensa, mas só depois de algumas centenas de metros de dados.
5. **Areia**: o fator 2,1–2,7 é de energia na mesma velocidade, não de velocidade. Quanto o ritmo cai na areia do córrego, só medindo.
6. **Jackson 1990**: amostra com poucas mulheres, sem validação no Brasil; os coeficientes que usei vieram de fontes secundárias (duas, iguais), não do PDF original.
7. **Curva de Campbell 2022**: ajustada nos EUA, com lidar; o caminhante "mediano" do AllTrails pode ser mais rápido que a média de quem caminha na roça.
8. **LCDA**: forma do termo de rampa conferida por plausibilidade física e pela velocidade econômica, não lida diretamente de uma página limpa.

---

## Fontes

Marca: **[aberto]** = li o texto (ou o trecho que cito); **[resumo]** = li só o resumo; **[busca]** = só vi no resultado de busca.

1. Campbell, M. J.; Dennison, P. E.; Butler, B. W.; Page, W. G. (2019). Using crowdsourced fitness tracker data to model the relationship between slope and travel rates. *Applied Geography* 106: 93–107. doi:10.1016/j.apgeog.2019.03.008. PDF: https://par.nsf.gov/servlets/purl/10097294 **[aberto, páginas 1–12]**
2. Campbell, M. J.; Dennison, P. E.; Thompson, M. P. (2022). Predicting the variability in pedestrian travel rates and times using crowdsourced GPS data. *Computers, Environment and Urban Systems* 97: 101866. doi:10.1016/j.compenvurbsys.2022.101866. PDF: https://par.nsf.gov/servlets/purl/10420114 **[aberto, inclusive Tabelas 1, 2 e A3]**
3. Wood, A.; Mackaness, W.; Simpson, T. I.; Armstrong, J. D. (2023). Improved prediction of hiking speeds using a data driven approach. arXiv:2303.16065. https://ar5iv.labs.arxiv.org/html/2303.16065 **[aberto, ~90 % do texto]**
4. Minetti, A. E.; Moia, C.; Roi, G. S.; Susta, D.; Ferretti, G. (2002). Energy cost of walking and running at extreme uphill and downhill slopes. *J Appl Physiol* 93: 1039–1046. Cópia: http://runscribe.com/wp-content/uploads/power/Minetti2002.pdf **[aberto]**; resumo no Europe PMC (PMID 12183501) **[resumo]**. A cópia da universidade (iris.unibs.it) e a da revista deram 403.
5. Tobler's hiking function. Wikipedia. https://en.wikipedia.org/wiki/Tobler%27s_hiking_function **[aberto]**
6. Naismith's rule (com Langmuir, Aitken, Tranter, Scarf). Wikipedia. https://en.wikipedia.org/wiki/Naismith%27s_rule **[aberto]**
7. Pacote R `movecost` (Alberti), documentação com as fórmulas de Tobler, Irmischer-Clarke, Rees, Márquez-Pérez, Kondo-Seino, Pandolf, Minetti, Herzog etc. https://search.r-project.org/CRAN/refmans/movecost/html/movecost.html **[aberto]**
8. Irmischer, I. J.; Clarke, K. C. (2018). Measuring and modeling the speed of human navigation. *Cartography and Geographic Information Science* 45(2). **[busca]**; fórmula conferida via fontes 1 e 7.
9. Asako, M.; Tahara, Y.; Ohsuga, A.; Sei, Y. (2024). Deep Learning-Based Travel Time Estimation in Hiking with Consideration of Individual Walking Ability. *Cybernetics and Information Technologies* 24(4). doi:10.2478/cait-2024-0033. https://reference-global.com/download/article/10.2478/cait-2024-0033.pdf **[aberto]**
10. Are Suggested Hiking Times Accurate? A Validation of Hiking Time Estimations for Preventive Measures in Mountains (2025). *Medicina* 61(1): 115. doi:10.3390/medicina61010115. Texto completo pelo Europe PMC (PMC11766859) **[aberto]**
11. Looney, D. P. et al. (2019). Estimating Energy Expenditure during Level, Uphill, and Downhill Walking. *Med Sci Sports Exerc* 51(9): 1954–1960. doi:10.1249/MSS.0000000000002002 **[busca]**
12. Looney, D. P. et al. (2019). Metabolic Costs of Standing and Walking in Healthy Military-Age Adults: A Meta-regression. *Med Sci Sports Exerc* 51(2): 346–351 **[busca]**
13. Looney, D. P. et al. (2021/2022). Modeling the Metabolic Costs of Heavy Military Backpacking. *Med Sci Sports Exerc* 54(4): 646–654. https://pmc.ncbi.nlm.nih.gov/articles/PMC8919998 **[aberto; equações com caracteres embaralhados]**
14. Jackson, A. S. et al. (1990). Prediction of functional aerobic capacity without exercise testing. *Med Sci Sports Exerc* 22(6): 863–870. Resumo no Europe PMC (PMID 2287267) **[resumo]**
15. Validação em mulheres (1996), *Med Sci Sports Exerc* (PMID 8832549) **[resumo]**
16. Non-Exercise Fitness Test Calculator. Topend Sports. https://www.topendsports.com/testing/tests/non-exercise.htm **[aberto]** (coeficientes de Jackson e escala PA-R)
17. Lejeune, T. M.; Willems, P. A.; Heglund, N. C. (1998). Mechanics and energetics of human locomotion on sand. *J Exp Biol* 201: 2071–2080. Resumo no Europe PMC (PMID 9622579) **[resumo]**
18. Kerhervé, H. A. et al. (2016). Pacing during an ultramarathon running event in hilly terrain. *PeerJ* 4: e2591. Europe PMC (PMC5088578) **[aberto]**
19. Kerhervé, H. A.; Millet, G. Y.; Solomon, C. (2015). The Dynamics of Speed Selection and Psycho-Physiological Load during a Mountain Ultramarathon. *PLoS ONE* 10(12): e0145482. Europe PMC (PMC4687124) **[aberto]**
20. Gutiérrez, H. et al. (2025). Real-Time Performance Prediction in Long-Distance Trail Running. *Sports* 13(11): 385. Europe PMC (PMC12656631) **[aberto]**
21. GPS Accuracy. gps.gov (arquivo). https://archive.gps.gov/systems/gps/performance/accuracy/ **[aberto]**
22. Maps and Tracks: Accuracy, Precision, and your Phone GPS (Part 2). CalTopo. https://blog.caltopo.com/2020/10/12/2232/ **[aberto]**
23. Witt, P. The Development of a Predictive Hiking Travel Time Model Accounting for Terrain Variations. GI_Forum. https://gispoint.de/fileadmin/user_upload/paper_gis_open/537521059.pdf **[aberto, só resumo e trechos]**
24. Strava Engineering. Improving Auto-Pause for Everyone. https://medium.com/strava-engineering/improving-auto-pause-for-everyone-13f253c66f9e **[busca; a página deu 403]**
25. Dalland, K. et al. (2025). Hybrid Human Model for Time of Hike Prediction. IEEE EMBC. doi:10.1109/EMBC58623.2025.11253206 **[busca]**
26. Hiking-time formulas: a review (2023). *Cartography and Geographic Information Science* 50(4). doi:10.1080/15230406.2023.2197625 **[busca]**
27. Skiba, W′bal e a fórmula de τ. Discussões em https://groups.google.com/g/golden-cheetah-users/c/fPcfvyHLTMc e https://arxiv.org/pdf/2108.04510 **[busca]**
28. Péronnet, F.; Thibault, G. (1989). Mathematical analysis of running performance and world running records. *J Appl Physiol* 67: 453–465 **[busca]** (queda logarítmica da potência aeróbia sustentável com a duração; não usei a fórmula porque não a conferi).

---

## Como refazer as contas

Script Node usado para a tabela 1.9, os tetos de velocidade (2.4) e os exemplos de energia (6.1, 6.3). Roda com `node arquivo.js`.

```js
// Lorentz de Campbell et al. 2022 (θ em graus) — Tabela A3
const P = {
  2.5: [-1.4190, 19.1535, 54.2746, -0.0215,  7.9526e-4],
  25:  [-1.6920, 19.4639, 60.8517,  0.0799,  4.2500e-4],
  50:  [-1.4579, 22.0787, 76.3271,  0.0525, -3.2002e-4],
  75:  [-1.2842, 23.1097, 75.7319,  0.1852, -1.0541e-3],
};
const lor = (deg, [a, b, c, d, e]) => c / (Math.PI * b * (1 + ((deg - a) / b) ** 2)) + d + e * deg;
const rad = deg => deg * Math.PI / 180;
const tobler = deg => 6 * Math.exp(-3.5 * Math.abs(Math.tan(rad(deg)) + 0.05)) / 3.6;      // m/s
const irmClarke = deg => 0.11 + Math.exp(-((100 * Math.tan(rad(deg)) + 5) ** 2) / 1800);   // m/s
const woodTerra = deg => Math.exp(1.580 - 0.00389 * Math.abs(deg) - 0.00965 * deg - 0.00248 * deg * deg) / 3.6;
const minettiCw = G => 280.5*G**5 - 58.7*G**4 - 76.8*G**3 + 51.9*G**2 + 19.6*G + 2.5;      // J/kg/m
const lcda = (S, G) => 1.44 + 1.94 * S ** 0.43 + 0.24 * S ** 4
  + 34 * S * G * (1 - 1.05 ** (1 - 1.1 ** (100 * G + 32)));                                // W/kg
const teto = (G, Pw) => { let lo = 0.05, hi = 2.5;                                            // S com lcda = Pw
  if (lcda(hi, G) <= Pw) return hi;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; lcda(m, G) > Pw ? hi = m : lo = m; }
  return lo; };
const jackson = (par, idade, imc, homem) => 56.363 + 1.921*par - 0.381*idade - 0.754*imc + 10.987*(homem ? 1 : 0);

// exemplos
console.log(lor(-1.4579, P[50]).toFixed(3));                      // 1.153 m/s (pico da mediana)
console.log(teto(0.25, 0.7 * 40 * 20.9 / 60).toFixed(2));          // 0.76 m/s (VO2máx 40, f = 0,7, G = 0,25)
console.log((Math.log(lor(0, P[75]) / lor(0, P[25])) / 1.349).toFixed(3)); // 0.102 (σ entre pessoas no plano)
```
