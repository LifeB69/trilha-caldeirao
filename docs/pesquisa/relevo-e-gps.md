# Relevo (DEM) e processamento de GPS para o mapa offline

Pesquisa feita em 2026-11-28 (UTC). Área: lat −16,335 a −16,285, lon −41,815 a −41,705 (perto de Comercinho, MG). Terreno rural: pasto, capoeira e árvores esparsas.

Cada afirmação traz uma das marcas abaixo:

- **[medido]**: rodei o comando ou o script nesta data e vi o resultado.
- **[lido]**: tirei da fonte citada; não conferi por conta própria.
- **[proposta]**: número ou método que eu recomendo, com o raciocínio. Ainda falta testar no campo.

---

## Parte A: qual modelo de elevação usar

### A.1 Comparação das fontes

| Fonte | Resolução | O que representa | Exatidão vertical publicada | Licença | Acesso sem criar conta |
|---|---|---|---|---|---|
| **SRTM GL1** (NASA, 2000) | 1″ (~30 m) | superfície (banda C entra um pouco na copa) | requisito de 16 m (90 %); avaliação global: ~6,2 m (90 %) na América do Sul [lido: Rodriguez et al. 2006] | domínio público | opentopodata `srtm30m` [medido]; Mapzen/Terrarium (`mapzen` no opentopodata dá os mesmos valores que o SRTM aqui [medido]) |
| **Copernicus GLO-30** (DLR/Airbus, TanDEM-X 2011–2015) | 1″ (~30 m) | **superfície** (DSM): inclui copa e prédios [lido] | viés < 0,05 m e RMSE < 0,55 m em solo nu contra lidar [lido: Simard et al., via busca]; sob mata o erro cresce com a altura da copa [lido] | licença Copernicus DEM: uso livre e gratuito, com atribuição [lido: AWS Registry] | **COG no AWS** (`copernicus-dem-30m`, "No AWS account required") lido por HTTP Range [medido] |
| **ANADEM v1** (UFRGS/IPH, Laipelt et al. 2024) | 30 m | **terreno** (DTM): Copernicus com o viés da vegetação removido por aprendizado de máquina (GEDI, ICESat-2, Landsat-8, Sentinel-2) | viés médio caiu de 9,6 m (Copernicus) para 1,5 m [lido: resumo do artigo]; aviso de listras/artefatos em mata densa [lido] | CC BY 4.0 [lido: metadados do OpenTopography e registro Crossref do artigo; a página do projeto não diz] | **GeoTIFF por blocos MGRS** em `metadados.snirh.gov.br`, aceita HTTP Range [medido]; também no Google Earth Engine (pede conta) |
| **FABDEM V1-2** (Bristol/Fathom, Hawker et al. 2022) | 1″ (~30 m) | terreno: Copernicus sem árvores e prédios | erro absoluto médio em floresta caiu de 5,15 m para 2,88 m; em área construída, de 1,61 m para 1,12 m [lido] | **CC BY-NC-SA 4.0** (não comercial, compartilha igual) [lido] | download em data.bris.ac.uk (ZIP de 10°×10°); não testei acesso por Range |
| **ALOS AW3D30 v4** (JAXA) | 1″ (~30 m) | superfície (ótico, estéreo) | estudos dão RMSE parecido com o do Copernicus (ex.: 6,6 m contra 6,7 m na China, ICESat-2) [lido] | gratuito, com atribuição à JAXA [lido] | **exige cadastro** na JAXA [lido]; OpenTopography exige chave de API. Fica de fora |
| **GEDTM30 v1.2** (OpenGeoHub, 2025–2026) | 1″ (~30 m) | terreno (conjunto de vários DEMs + aprendizado de máquina) | reduz o RMSE do Copernicus em 10 % (copa de 10–50 %) e 27 % (copa > 50 %) [lido] | CC BY 4.0 [lido: Zenodo] | COG global único de 432 GB em `s3.opengeohub.org`, aceita Range [medido]; **lento**: blocos de 2048×2048, ~1 min por ponto [medido] |
| **ASTER GDEM v3** | 1″ | superfície | costuma ser o mais ruidoso dos 30 m (conhecimento geral; não conferi fonte nesta pesquisa) | livre | opentopodata `aster30m` [medido] |
| **Open-Elevation** (API pública) | ? | ? | — | — | `api.open-elevation.com` [medido]; deu valores **10–16 m acima** de todos os outros e não diz qual fonte usa. Não usar |
| **Open-Meteo Elevation** | 90 m (Copernicus GLO-90 [lido]) | superfície | — | API gratuita só para uso não comercial; atribuição ao Copernicus e ao Open-Meteo [lido] | `api.open-meteo.com/v1/elevation` [medido]; resolução grossa demais para declividade de trilha |
| ETOPO1, GEBCO 2020 | 1,8 km / 450 m | — | — | — | opentopodata [medido]; só servem para ver que estão longe (até 57 m de erro aqui) |

Também existe o **TOPODATA** (INPE), um SRTM refinado de 2008. É um derivado do SRTM e não traz nada que o ANADEM não traga. Não testei.

### A.2 Valores medidos nos 4 pontos [medido]

Interpolação bilinear em todos. No opentopodata o padrão é bilinear [lido: documentação da API]; para Copernicus, ANADEM e GEDTM30 fiz a bilinear no meu script. Respeitei o intervalo de pelo menos 1,5 s entre chamadas.

| Ponto | SRTM 30 m | SRTM 90 m | ASTER | Mapzen | **Copernicus** | **ANADEM** | GEDTM30 | Open-Meteo (90 m) | Open-Elevation | GPX do repositório |
|---|---|---|---|---|---|---|---|---|---|---|
| −16.300419, −41.792539 (início da rota 1) | 573 | 576 | 572 | 573 | 570,3 | 570,0 | 571,2 | 585 | 580,1 | 563 |
| −16.3126634, −41.7232089 | 457 | 457 | 453 | 457 | 453,7 | 453,9 | 452,4 | 454 | 470,0 | — |
| −16.3100878, −41.7227365 (fazenda) | 462 | 463 | 455 | 462 | 457,7 | 456,5 | 456,8 | 461 | 477,8 | 452 |
| −16.3029918, −41.7263961 | 493 | 503 | 490 | 493 | 487,1 | 491,5 | 488,2 | 496 | 505,1 | — |

Altitudes em metros sobre o geoide (SRTM: EGM96; Copernicus e ANADEM: EGM2008 [lido]). Os modelos de 30 m concordam entre si em ±5 m. O SRTM fica de 2 a 6 m acima do Copernicus.

**Armadilha encontrada [medido]:** o GeoTIFF do Copernicus usa `PixelIsPoint` (`GTRasterTypeGeoKey = 2`): a coordenada do canto se refere ao **centro** do primeiro pixel. Com a biblioteca `geotiff.js` 2.1.3, `getBoundingBox()` devolve −42…−41 sem o meio pixel de correção. Antes de corrigir, a diferença Copernicus − ANADEM ao longo da rota tinha desvio-padrão de 4,2 m; depois de corrigir (centro do pixel i = x0 + i·res, sem o +0,5), caiu para 2,0 m. O ANADEM e o GEDTM30 usam `PixelIsArea` e não têm esse problema.

### A.3 Teste ao longo da rota 1, opção A (9,29 km, do GPX do repositório) [medido]

Reamostrei a linha a cada 10 m (929 pontos) e li cada DEM por bilinear. Para o SRTM usei o opentopodata a cada 30 m (310 pontos, 4 chamadas).

Diferenças ao longo da rota (média ± desvio-padrão):

- Copernicus − ANADEM: **+1,3 ± 2,0 m** (máximo +7,7 m). É o efeito da vegetação que o ANADEM tirou: pequeno no pasto, alguns metros nos trechos com árvores.
- Copernicus − SRTM: −1,6 ± 2,9 m.
- SRTM − `<ele>` do GPX: **+10,8 ± 1,7 m**. A altura do geoide aqui é N = −10,08 m (EGM2008) e −11,07 m (EGM96) [medido: GeographicLib GeoidEval]. Hipótese, não verificada: o `<ele>` do GPX atual pode estar em altura **elipsoidal** (SRTM menos 11 m) ou vir de outra fonte. Não use esse `<ele>` para nada sem refazer.

Subida e descida acumuladas (m) com tratamentos diferentes:

| Tratamento | SRTM | Copernicus | ANADEM |
|---|---|---|---|
| cru, passo de 10 m | — | 317 / 434 | 311 / 427 |
| cru, passo de 30 m | 332 / 446 | 307 / 423 | 300 / 415 |
| passo de 30 m + histerese de 3 m | 292 / 406 | 277 / 393 | 263 / 379 |
| média móvel de 90 m (passo de 30 m) | 282 / 394 | 286 / 400 | 276 / 390 |
| média móvel de 90 m + histerese de 2 m | 264 / 374 | 267 / 381 | 259 / 374 |
| passo de 10 m, média móvel de 110 m | — | 280 / 395 | 270 / 386 |

Declividade (|Δh| / distância, depois da média móvel de 90 m): mediana de 6–7 %, percentil 90 de ~15 % e máximo de 25–30 % nos três modelos.

Leitura: suavizar tira de 10 a 15 % da subida "crua". Quase tudo o que sai é degrau de pixel e ruído, não morro. Depois da suavização os três modelos concordam em ±10 m na subida total. **Não sei qual número é o verdadeiro**: para saber, falta uma referência independente (lidar, ou GPS geodésico na trilha).

### A.4 Recomendação

**Usar o ANADEM v1 (bloco `24K`), com o Copernicus GLO-30 como conferência.**

- É um modelo de **terreno**: sob as árvores, a declividade não sai inflada pela copa, que é o problema de Copernicus, SRTM e ALOS.
- Foi feito e validado para a América do Sul. A licença CC BY 4.0 permite repositório público e uso livre, com atribuição.
- Baixa sem conta e por HTTP Range: só os bytes da área [medido].
- Na nossa área ficou a 1,3 m em média do Copernicus [medido]. Se os artefatos de listra citados pelos autores aparecerem em algum trecho, troque por Copernicus nesse trecho.
- O FABDEM fica de fora por causa da licença NC-SA (o repositório é público, e "não comercial" amarra o projeto). O ALOS fica de fora porque exige cadastro.

**Como levar para o celular (offline):** não consultar API nenhuma durante a caminhada.

1. Uma vez, no computador, recorte a janela da área (≈ 413 × 191 pixels) do COG do ANADEM com `geotiff.js` `readRasters({window})` ou com `gdal_translate -projwin`. Grave como `Int16` em decímetros: ~155 KB sem compressão, menos com gzip. Coloque no repositório com a atribuição: "ANADEM v1, Laipelt et al. 2024, CC BY 4.0".
   - Medido: a janela do Copernicus (401 × 185 pixels) veio em 2,2 s e a do ANADEM em 1,2 s, por Range.
2. No navegador, carregue o arquivo como `Int16Array` e faça interpolação **bilinear** (código abaixo).

**Como amostrar para a declividade não ficar ruidosa [proposta, apoiada no teste da seção A.3]:**

1. Reamostre a linha da trilha a cada **10 m** (por distância, não pelos vértices).
2. Leia a altitude por bilinear em cada ponto.
3. Suavize o perfil com **média móvel de ~90–110 m** (9 a 11 amostras de 10 m) ou com um gaussiano de σ ≈ 30 m. Uma janela menor que ~3 pixels (90 m) deixa passar o degrau dos pixels de 30 m.
4. Declividade de cada trecho: diferença de altitude no perfil suavizado sobre uma **base de 30–50 m** (o valor no ponto i é (h[i+k] − h[i−k]) / (2k·10 m), com k = 2 ou 3). Mostre ao usuário a declividade de trechos de ~100 m (média), com o máximo do trecho.
5. Subida e descida acumuladas: perfil suavizado com **histerese de 2 m** (só conta quando a altitude se afasta 2 m do último ponto de referência).

```js
// grade: {x0, y1, rx, ry, W, H, data: Int16Array em decímetros}; x0/y1 = canto do pixel (PixelIsArea)
function altitude(g, lat, lon) {
  const fx = (lon - g.x0) / g.rx - 0.5, fy = (g.y1 - lat) / g.ry - 0.5;
  const x = Math.floor(fx), y = Math.floor(fy), dx = fx - x, dy = fy - y;
  const v = (i, j) => g.data[(y + j) * g.W + (x + i)] / 10;
  return v(0,0)*(1-dx)*(1-dy) + v(1,0)*dx*(1-dy) + v(0,1)*(1-dx)*dy + v(1,1)*dx*dy;
}
```

---

## Parte B: processar o GPS do celular (sem barômetro)

### B.1 O que a API do navegador entrega [lido: W3C Geolocation API]

- `coords.accuracy`: raio em metros com **68 % de confiança (1 desvio-padrão)**. A especificação mudou de 95 % para 68 %; alguns textos antigos (inclusive do MDN) ainda dizem 95 %.
- `coords.altitude`: metros **acima do elipsoide WGS 84**, não do nível do mar. `altitudeAccuracy` também a 68 %. Aqui o geoide está a −10,1 m [medido], então uma altitude elipsoidal correta sai **~10 m abaixo** do DEM.
  - Não sei se o Chrome do Android entrega elipsoidal ou nível do mar na prática (o Android 14 passou a ter `getMslAltitudeMeters`). Teste no campo: pare num ponto aberto e compare com o DEM. Se a diferença média for ~−10 m, é elipsoidal.
- **Posições só chegam com a página visível.** Pela especificação, se o documento estiver oculto, as atualizações do `watchPosition` são descartadas até ele voltar a ficar visível; o tempo oculto também não conta no `timeout`.

### B.2 Tela apagada e aba em segundo plano (Chrome e Brave no Android)

- **Tela apagada, outro app na frente ou outra aba: o `watchPosition` para.** A especificação manda isso (seção B.1) [lido]. Relatos de desenvolvedores e um bug do Firefox confirmam que o Chrome do Android não mantém o `watchPosition` nem com o app em segundo plano nem com a aba fora de foco; o ícone do GPS some ao ir para a tela inicial [lido]. Não achei documento oficial do Chrome sobre isso. O Brave é Chromium; presumo o mesmo comportamento, sem ter verificado.
- **Screen Wake Lock (`navigator.wakeLock.request('screen')`):** mantém a tela acesa e, com isso, a página visível, e o GPS continua [lido: MDN, artigo do Chrome; Chrome 84+]. Exige HTTPS. O navegador solta a trava sozinho quando a página fica oculta ou a bateria está baixa (modo de economia), por isso é preciso **pedir de novo no `visibilitychange`**. A `v1/index.html` e a `teste/index.html` deste repositório já fazem isso. Não sei se o Brave tem a API: a página `teste/` mostra no próprio celular.
- **Outros truques:** áudio mudo em loop, Service Worker, Web Worker ou "background sync" não mantêm o GPS: a regra é a visibilidade do documento, não a página estar viva [lido: especificação; inferência minha para cada truque]. Não há API web de localização em segundo plano.
- **O que fazer [proposta]:**
  1. Use o Wake Lock, tela escura (tema escuro) e brilho baixo.
  2. Ao voltar de um intervalo oculto, marque uma **lacuna** na gravação: não ligue os pontos em linha reta, nem conte essa distância como caminhada medida.
  3. Para gravar a trilha nova com a tela apagada, use um app nativo de GPS livre que exporte GPX e importe o GPX na página.

### B.3 Pipeline recomendado para cada gravação [proposta, com fontes]

Opções do `watchPosition`: `{enableHighAccuracy: true, maximumAge: 0, timeout: 30000}`.

1. **Filtro por exatidão:**
   - Descarte fixos com `accuracy > 25 m`. Celular a céu aberto costuma dar de 2 a 10 m; sob copa fechada, de 3 a 11 m em receptores comuns [lido: estudos de GNSS sob copa].
   - Descarte também os primeiros fixos até aparecer um com `accuracy ≤ 15 m` (fixo frio).
   - Descarte fixos com velocidade implícita **> 3 m/s** em relação ao último ponto aceito. Isso é mais de 10 km/h, impossível andando em trilha.
2. **Suavização com Kalman simples**, uma por eixo, em metros locais (ENU), com modelo de "posição constante + ruído de processo":
   - variância da medida R = `accuracy²`;
   - na previsão, a variância cresce Q = q²·Δt, com q ≈ **1,5 m/s** (passo de caminhada);
   - ganho K = P/(P+R).
   - É o filtro clássico de ~20 linhas descrito na resposta de "Smooth GPS data" (Stack Overflow, 1134579). Ele pesa naturalmente os fixos ruins.
   - Alternativa mais simples: média móvel ponderada por 1/accuracy² em janela de 5 fixos.
3. **Distância sem inflar com o tremor:**
   - Erro aleatório de posição sempre **aumenta** a distância medida [lido: Ranacher et al. 2016].
   - Só acrescente distância quando o ponto suavizado se afastar **≥ max(5 m, accuracy)** do último ponto contado. Some a distância entre pontos contados.
   - Com o aparelho parado, nada se acumula.
4. **Detecção de parada:**
   - Está parado se todos os fixos dos últimos **120 s** ficam num raio de **15 m** do centroide, ou se a velocidade suavizada fica abaixo de **0,3 m/s** por 60 s.
   - Sai da parada quando passa de 20 m do centroide.
   - É a ideia de "stay point" de Li et al. 2008 (lá, 200 m / 30 min para cidade), com a escala ajustada para caminhada.
   - Durante a parada, grave um único ponto (o centroide) e o tempo parado.
5. **Altitude: use o DEM, não o GPS.**
   - Sem barômetro, a altitude do GPS erra em geral 1,5 a 3 vezes mais que a posição horizontal (geometria dos satélites) [não conferi fonte nesta pesquisa; é regra geral de GNSS, e o `altitudeAccuracy` do próprio celular mostra o valor].
   - Pinte a declividade e calcule a subida acumulada **pelo perfil do DEM** ao longo da trilha (Parte A).
   - Guarde a altitude do GPS só para diagnóstico (ver o teste dos −10 m na seção B.1).

### B.4 Juntar ida e volta de uma trilha ainda sem mapa [proposta]

1. **Prepare cada gravação** pelo pipeline B.3, inverta a da volta e **reamostre as duas a cada 5 m** por distância.
2. **Emparelhe:** para cada ponto da ida, o ponto mais próximo da volta, com janela de busca restrita (a ordem precisa avançar: índice do par em [j−20, j+40]). Assim o caminho não se cruza consigo mesmo.
3. **Meça a separação:** a **distância de Fréchet discreta** (Eiter e Mannila 1994; Alt e Godau 1995) dá o pior caso respeitando a ordem; o percentil 90 das distâncias ponto a ponto dá o caso típico.
4. **Decida:**
   - Dois registros independentes com σ ≈ 5 m por eixo têm diferença com σ ≈ 7 m por eixo. O raio que contém 95 % da diferença 2D é ≈ 2,45 × 7 ≈ **17 m**.
   - **Média:** se o p90 ≤ **15 m** e o Fréchet ≤ **25 m**, faça a média ponto a ponto ponderada por 1/accuracy² e suavize de novo com janela de 15 m.
   - **Separe:** se algum trecho contínuo de ≥ **30 m** tiver separação > **25 m**, corte ali. Os trechos parecidos viram média, e os diferentes viram **caminhos separados** (provável bifurcação ou atalho). Quem confirma qual é o certo é o usuário.
   - Esses limites dependem da exatidão real no local. Depois da primeira caminhada, meça a separação típica e ajuste.

---

## Fontes

- W3C, *Geolocation API* (Recomendação): https://www.w3.org/TR/geolocation/ (altitude elipsoidal, 68 %, visibilidade)
- MDN, *Screen Wake Lock API*: https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
- Chrome for Developers, *Stay awake with the Screen Wake Lock API*: https://developer.chrome.com/articles/wake-lock
- Mozilla Bugzilla 1482733, comparação do comportamento em segundo plano com o Chrome: https://bugzilla.mozilla.org/show_bug.cgi?id=1482733
- Laipelt, L. et al. (2024), *ANADEM: A Digital Terrain Model for South America*, Remote Sensing 16(13):2321, doi:10.3390/rs16132321. Página: https://hge-iph.github.io/anadem/. Blocos: https://metadados.snirh.gov.br/files/anadem_v1_tiles/anadem_v1_24K.tif. OpenTopography: https://opentopography.org/node/3617
- Hawker, L. et al. (2022), *A 30 m global map of elevation with forests and buildings removed* (FABDEM), Environ. Res. Lett., doi:10.1088/1748-9326/ac4d4f
- Copernicus DEM no AWS: https://registry.opendata.aws/copernicus-dem/
- JAXA AW3D30 (cadastro): https://www.eorc.jaxa.jp/ALOS/en/aw3d30/registration.htm
- GEDTM30 v1.2 (Zenodo): https://zenodo.org/records/14900180; artigo: https://peerj.com/articles/19673
- Rodriguez, E., Morris, C. S., Belz, J. E. (2006), *A Global Assessment of the SRTM Performance*, PE&RS 72(3):249–260, doi:10.14358/PERS.72.3.249
- Open Topo Data, API pública (100 pontos por chamada, 1 chamada/s, 1000/dia): https://www.opentopodata.org/
- GeographicLib GeoidEval (altura do geoide): https://geographiclib.sourceforge.io/cgi-bin/GeoidEval
- Ranacher, P. et al. (2016), *Why GPS makes distances bigger than they are*, IJGIS 30(2):316–333, doi:10.1080/13658816.2015.1086924
- Li, Q., Zheng, Y. et al. (2008), *Mining user similarity based on location history*, ACM SIGSPATIAL GIS (stay points)
- Eiter, T., Mannila, H. (1994), *Computing discrete Fréchet distance*, TU Wien CD-TR 94/64; Alt, H., Godau, M. (1995), IJCGA 5:75–91
- Stack Overflow, *Smooth GPS data* (filtro de Kalman simples): https://stackoverflow.com/questions/1134579/smooth-gps-data
- Exatidão de GNSS sob copa (receptores comuns): https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10016660/

## Como refazer as medições

Comandos que rodei (Node 22 e `geotiff@2.1.3`):

```sh
# SRTM e outros no opentopodata (até 100 pontos por chamada, 1 por segundo)
curl "https://api.opentopodata.org/v1/srtm30m?locations=-16.300419,-41.792539|-16.3029918,-41.7263961"
# Copernicus GLO-30, bloco que cobre a área (lido por Range com geotiff.js fromUrl)
https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S17_00_W042_00_DEM/Copernicus_DSM_COG_10_S17_00_W042_00_DEM.tif
# ANADEM v1, bloco MGRS 24K (580 MB; lido por Range)
https://metadados.snirh.gov.br/files/anadem_v1_tiles/anadem_v1_24K.tif
```
