# Mapa da trilha do Caldeirão — projeto (versão 2)

Data: 2026-11-28. Repositório público `LifeB69/trilha-caldeirao`, site em https://lifeb69.github.io/trilha-caldeirao/.
Pesquisa que apoia este documento: `docs/pesquisa/ritmo-cansaco-esforco.md`, `docs/pesquisa/relevo-e-gps.md`, `docs/pesquisa/navegador-e-qr.md`.
Notas sobre as pessoas do grupo ficam em `privado/` (fora do git). **Nada pessoal entra no repositório**: nem nomes, nem saúde, nem perfis, nem gravações.

## 1. Para que serve

Um grupo de 2 a 3 amigos vai a pé até o Caldeirão do Genipapo (Comercinho, MG) e volta pelo mesmo caminho (~10,4 km cada sentido, ~21 km ao todo) por estrada de terra, pelo leito de areia de um córrego ("corredores areia" para eles; no mapa fica o nome oficial), atravessando uma fazenda sem caminho mapeado e subindo até o caldeirão. Não há sinal. O dono do mapa já fez o trajeto e se perdeu várias vezes nas encruzilhadas.

O mapa precisa, sem internet:
1. mostrar onde a pessoa está e para onde virar em cada encruzilhada;
2. dizer quanto falta, em tempo, aprendendo o ritmo real de quem anda, levando em conta o relevo e o cansaço;
3. gravar caminhos que nenhum mapa tem (dentro da fazenda) e guardá-los como "rota descoberta";
4. guardar um perfil simples de cada um, com histórico datado, e, **só se os celulares trocarem dados**, mostrar números de cada um, do grupo e um ranking de esforço.

Sucesso: ninguém se perde; a previsão de chegada fica dentro da faixa mostrada na maior parte do tempo; os caminhos da fazenda ficam gravados para a próxima vez; o mapa funciona inteiro em modo avião.

## 2. Metas, não metas e o que seria fracasso

**Metas**
- Funcionar offline, instalado como app, no **Chrome do Android (base)**. Brave é secundário: o do dono é endurecido e bloqueia câmera, sensores e compartilhar.
- Rota principal = Rota 1 Opção A do Google (9,3 km) com o trecho da A9 trocado pela estrada de cima; depois a travessia da fazenda; depois a Rota 2 até o caldeirão.
- Todo outro caminho conhecido aparece como "rota alternativa", mesmo sem saber se passa.
- Previsão de chegada que aprende o ritmo por tipo de declividade e modela o cansaço.
- Rotas descobertas, com junção da ida e da volta.
- Perfis com histórico; seção de grupo e ranking que só existe depois de uma troca de dados.
- Girar o mapa.

**Não metas**
- Firefox, iPhone, computador como alvo (pode até funcionar, mas não é testado).
- Servidor, conta, login online, sincronização pela internet.
- Calcular rota nova sozinho (roteamento). O mapa mostra as linhas; quem escolhe é o grupo.
- Conselho médico ou campo de saúde no perfil.
- Imagem de satélite de fundo (as licenças das fontes boas proíbem guardar offline; ver §9).

**Fracasso, mesmo que "funcione"**
- O mapa não abre ou perde a posição no meio da trilha sem avisar.
- Dados pessoais acabam no repositório público.
- Ranking ou números de outra pessoa aparecem sem que os dados dela tenham chegado de verdade, ou aparecem como medidos quando são estimados.
- Previsão de chegada com cara de exata (um número só) quando a incerteza é grande.
- Bateria acaba antes do caldeirão por culpa do mapa sem que ele tenha avisado.

## 3. Restrições conhecidas (medidas ou lidas)

- **GPS só com a página visível.** Com a tela apagada ou o navegador em segundo plano, as posições param de chegar (especificação W3C; confirmar no teste do celular). O mapa mantém a tela acesa com Wake Lock e pede a trava de novo ao voltar a ficar visível. O Strava, rodando em paralelo, grava com a tela apagada e serve de reserva; o GPX dele pode ser importado depois.
- **Brave:** sensores de movimento vêm bloqueados por padrão e a página recebe `null` sem pedido (o mapa detecta e explica onde liberar); instalar vira só atalho (sem WebAPK); Web Bluetooth desligado; o bloqueio de fingerprinting mexe nos pixels do canvas (pode atrapalhar leitor de QR em JavaScript).
- **Bluetooth entre celulares pelo navegador é impossível** (a página nunca é periférico). Substituído por QR e por arquivo via Quick Share.
- **Bússola** dá o norte magnético; aqui a declinação passa de 20° e precisa ser corrigida (valor da região calculado uma vez pelo modelo WMM e gravado nos dados).
- **Relevo:** ANADEM v1 (30 m, vegetação removida, CC BY 4.0), bloco 24K. Copernicus GLO-30 só para conferência. Os modelos concordam em ±5 m nos pontos; a subida total tem incerteza de ±10 m.
- **RAM e bateria do celular:** o A30s é o mais fraco do grupo; desenho em canvas simples, sem bibliotecas grandes. A tela é AMOLED: tema escuro economiza.
- **Resultado do teste do celular** (A30s, Android 11, 28/11):
  - Chrome: GPS ✔ (precisão 22–30 m dentro de casa), bússola ✔ (`deviceorientationabsolute`), tela acesa ✔, vibrar ✔, câmera + `BarcodeDetector` lendo QR ✔, ler arquivo ✔, instalar ✔, guardado offline ✔, `persist()` negado.
  - Brave (endurecido): bússola, câmera e compartilhar negados.
  - Os dois: **GPS para com a tela apagada** (0 posições), confirmado; compartilhar `.json` deu NotAllowedError.

## 4. Abordagens consideradas

| | Como | Ganha | Perde |
|---|---|---|---|
| **A (escolhida)** | App web instalável (PWA) no GitHub Pages, JavaScript puro, sem etapa de build | GPS funciona (https), offline por service worker, atualiza sozinho, abre no Brave e no Chrome | traçado da trilha fica público (o dono aceitou) |
| B | Um arquivo HTML no celular, aberto no Brave | privado | GPS incerto em `file://`, sem instalar, sem service worker |
| C | Só GPX num app pronto (Organic Maps, OsmAnd) | robusto, grava com tela apagada | sem previsão que aprende, sem descobertas do jeito pedido, sem perfis/ranking |

C continua como reserva: o GPX fica no site.

Troca de dados: **QR em sequência (principal)**, **arquivo via Quick Share (reserva)**. Web Bluetooth e WebRTC com troca manual foram descartados (impossível / frágil).

## 5. O que o dono decidiu

- Hospedagem no GitHub Pages, repositório público, autorizado em 2026-11-28.
- Rota principal: Rota 1 Opção A, trocando só o trecho da A9 pela estrada de cima (nós 142–153 da via OSM sem classificação, de 3922 m a 4478 m da rota A; 358 m contra 549 m, mesma descida de ~60 m).
- Todo caminho achado vira "rota alternativa", com aviso de que a passagem não é confirmada.
- Rota descoberta: grava o caminho novo; na volta, se for quase o mesmo, faz média; se for afastado, vira outra rota.
- Perfil: nome ou apelido, idade, gênero, peso, altura, nível de condicionamento. Fica registrado (com data) para ninguém mudar depois sem deixar rastro.
- Grupo e ranking **não aparecem** no layout até uma troca de dados acontecer.
- Supor que, na maior parte do tempo, só um celular grava, e que paradas têm motivo desconhecido.
- Navegadores: **Chrome é a base** (decidido depois do teste, 28/11). Brave só como secundário; Firefox fora.
- Sem a caixa "cansa mais em subida forte" no perfil (o dono pediu para tirar).
- A trilha é em **2026-11-29**; a construção é na noite de 28/11. Volta pelo mesmo caminho (Rota 1).
- Nome do córrego: o do mapa.

## 6. Desenho

### 6.1 Telas e fluxo

```
┌───────────────────────────────┐
│ [GPS] [Seguir] [Giro] [Ida/Volta] [≡] │  barra de cima
│                               │
│        mapa (canvas)          │  linhas: principal (laranja), alternativas
│           ▲ você              │  (cinza tracejado), descobertas (azul),
│                       N↑      │  rastro (vermelho fino), curvas A1…An
│ ⚠ aviso de curva / fora da rota │
├───────────────────────────────┤
│ ↰ A9 em 120 m · esquerda      │  próxima curva
│ Chegada 10:40 (10:25–10:58)   │  previsão com faixa
│ feito 4,1 km · falta 8,9 km   │
│ ▁▂▄▆▇▅▃ perfil do relevo      │
└───────────────────────────────┘
Menu ≡: Perfil · Caminhadas · Rotas descobertas · Trocar dados · Grupo (só depois de troca) · Ajuda
```

- Primeiro uso: assistente curto (liberar localização; no Brave, sensores; instalar; criar o perfil do dono do celular).
- "Giro" alterna: norte para cima → direção da caminhada (rumo do GPS em movimento) → bússola. Dois dedos giram à mão (volta ao norte com um toque na seta N).
- Rótulos e a seta do usuário ficam legíveis com o mapa girado.
- Tema escuro por padrão durante a caminhada (AMOLED); claro opcional.

### 6.2 Dados da trilha (gerados uma vez, ficam no repositório)

Arquivo `dados/trilha.json` (ou `.js`), gerado por um script em `ferramentas/` a partir do que já foi baixado (rotas do Google decodificadas, OSM, ANADEM):
- **principal**: pontos [lat, lon, ele] a cada ~10 m, com distância acumulada, declividade suavizada (média móvel de ~100 m, declividade em base de 30–50 m, subida com histerese de 2 m) e **tipo de piso** por trecho (estrada / areia do córrego / fazenda sem caminho / subida final), marcado à mão a partir do mapa.
- **curvas** recalculadas para a nova principal (numeração A1…An de novo; o trecho da A9 muda).
- **travessia da fazenda**: linha reta tracejada entre "Fim da Rota 1 (porteira)" e "Ponto A da Rota 2", rotulada "sem caminho conhecido". Ela vale para distância e previsão até virar descoberta.
- **alternativas**: as opções B e C do Google, todas as vias e trilhas do OSM na área, e o trecho antigo da A9.
- **relevo**: recorte do ANADEM da área em Int16 (decímetros), ~155 KB, para dar altitude a qualquer ponto novo (descobertas, rastro).
- **declinação magnética** da região.
- Pontos: Início, Porteira (fim R1), Ponto A (R2), Caldeirão.

### 6.3 Posição (GPS)

- `watchPosition` com alta precisão; Wake Lock ligado enquanto o GPS estiver ligado.
- Filtro: descartar precisão > 25 m, as primeiras posições até aparecer uma ≤ 15 m, e saltos que exigiriam > 3 m/s. Kalman simples (R = precisão², q ≈ 1,5 m/s).
- Distância só soma quando o ponto anda pelo menos max(5 m, precisão).
- Altitude vem do relevo, não do GPS.
- Projeção na linha ativa: distância percorrida, distância à linha, próxima curva. Fora da rota: > 40 m da principal com precisão < 60 m → aviso; se estiver perto de uma alternativa ou descoberta, diz qual.
- Aviso de curva a ~60 m com vibração (vibrar só depois do primeiro toque na tela, regra do navegador).
- Sinal de GPS perdido > 30 s: aviso na tela.
- Ida/Volta inverte a principal e as curvas; destino padrão = Caldeirão (ida) / Início (volta).

### 6.4 Previsão de chegada (calculadora)

Funções puras, testadas em Node (§8). Fórmulas e fontes em `docs/pesquisa/ritmo-cansaco-esforco.md`.

1. **Curva base** de velocidade × declividade: Lorentz mediana de Campbell, Dennison e Thompson (2022), θ em graus, válida em |θ| ≤ 30°.
2. **Ponto de partida pessoal**: a curva base vezes um fator do perfil (condicionamento, idade), limitada por um teto de gasto (LCDA ≤ 0,7 × VO2máx estimado por Jackson 1990).
3. **Aprendizado**: multiplicador em escala log por faixa (descida forte, descida, plano, subida, subida forte, e piso areia à parte), estimado por Σ tempo previsto / Σ tempo real, encolhido para o multiplicador global com peso D/(D+D0), D0 ≈ 300 m; o global encolhe para o ponto de partida pessoal. Somas descontadas por distância (meia-vida de 3 km). Só tempo **em movimento** entra.
4. **Cansaço**: F = exp(−α·km-esforço) · exp(−β·B); km-esforço = km + subida/100; B = "dívida de subida" que decai com τ ≈ 4 min (explica o plano lento logo depois de uma subida). Partida: α = 0,005, β = 0,002 por metro; α e β são ajustados depois de cada caminhada gravada.
5. **Paradas**: parada = ficar num raio de max(15 m, 2 × precisão) por ≥ 60 s. Motivo desconhecido (pode ser esperar alguém). Previsão = tempo em movimento × (1 + s), s = fração de parada aprendida, encolhida para 0,20. Paradas > 15 min ficam fora da fração.
6. **Faixa**: T · exp(±1,28σ), juntando a incerteza do multiplicador, erro de modelo de 0,10 e a do cansaço; paradas com faixa assimétrica (0,5s a 1,8s). Mostrar "chegada HH:MM (HH:MM–HH:MM)" e, para a próxima curva, só minutos.
7. **Memória entre caminhadas**: os multiplicadores aprendidos ficam no perfil do dono do celular; a volta já começa com o que a ida ensinou. GPX importado (Strava) também ensina.

### 6.5 Rotas descobertas

- O rastro é gravado sempre que o GPS está ligado.
- Trecho novo: sair a > 25 m de toda linha conhecida por ≥ 30 m seguidos abre um trecho; voltar a < 15 m de uma linha conhecida fecha. Ao fechar, o mapa pergunta um nome (padrão "Descoberta 1, 2…") e guarda.
- Junção com a volta: inverter a volta, reamostrar as duas a cada 5 m, emparelhar pelo ponto mais próximo com janela; se p90 ≤ 15 m e Fréchet ≤ 25 m → média ponderada pelo número de passagens; onde houver ≥ 30 m seguidos com separação > 25 m → o pedaço vira descoberta separada. Limiares revistos depois da primeira caminhada.
- Uma descoberta que liga a porteira ao Ponto A pode virar a linha ativa da travessia (botão "usar esta").
- Exportar descobertas em GPX (para o dono mandar e, se quiser, elas entrarem no mapa público numa versão seguinte, por pedido dele).

### 6.6 Perfil

- Campos: apelido (obrigatório), nome, idade, gênero, peso (kg), altura (cm), condicionamento 1–5 (com descrição de cada nível). (Sem campo de saúde.)
- Cada salvamento cria uma **versão datada**; versões antigas não são apagadas e aparecem no histórico. Cada caminhada guarda uma cópia do perfil do momento.
- Cada celular tem o perfil do seu dono. Perfis de outros só chegam pela troca.
- Fica só no celular (IndexedDB). Botão "apagar meus dados" com confirmação.

### 6.7 Troca de dados e grupo

- **Pacote**: perfil (com histórico), caminhadas (rastro reamostrado, paradas, estatísticas por faixa) e descobertas, só o que mudou desde a última troca com aquela pessoa. JSON → `deflate-raw` → Base45 → sequência de QRs versão 15–20, correção M, em ciclo. Quem recebe lê com a câmera, junta pelo id e, em conflito, fica a versão mais recente.
- Leitura: `BarcodeDetector` quando existe; senão decodificador em JavaScript (`qr-scanner`, MIT, copiado para o repositório). Geração: `lean-qr` ou `qrcode-generator` (MIT).
- **Reserva**: exportar o pacote como arquivo **`.txt`** com `navigator.share` (Quick Share/Bluetooth) e importar com `<input type=file>`. No teste, compartilhar `.json` deu NotAllowedError no Chrome; a lista de tipos que o Chrome aceita inclui texto. Se falhar de novo, cair para baixar o arquivo. Também importa GPX (Strava).
- **Seção Grupo**: o item de menu e a tela só existem depois que pelo menos um pacote de outra pessoa foi importado.
  - Por pessoa: distância, tempo em movimento, paradas, ritmo por faixa, energia.
  - Juntos: trechos em que os rastros estiveram a < 50 m no mesmo minuto; ritmo do grupo = o do mais lento em cada trecho.
  - Ranking de esforço, do maior ao menor: **energia** (LCDA × massa × tempo; sem rastro próprio, Minetti × massa × distância do rastro de quem gravou) e **esforço relativo** (energia ÷ capacidade estimada por Jackson). Cada número diz se é **medido** (rastro próprio) ou **estimado** (rastro de outra pessoa + perfil). Diferenças < 15 % aparecem como empate.

### 6.8 Offline e atualização

- Service worker guarda tudo (página, dados, relevo, bibliotecas). Versão no nome do cache; ao abrir com internet, atualiza e avisa "nova versão, toque para usar". Nunca troca de versão no meio de uma caminhada gravando.
- `navigator.storage.persist()` pedido ao criar o perfil.
- `teste/` continua no site até o fim; `v1/` fica como reserva.

### 6.9 Bateria

- Tela acesa + GPS é o maior gasto. Medir no teste real (% por hora no A30s). Mostrar o nível da bateria se o navegador der (`getBattery` existe no Chrome; no Brave, verificar) e avisar em 20 %.
- Recomendação ao grupo (texto na ajuda): carregador portátil; um celular com o mapa aceso por vez, os outros só com o Strava.

## 7. Organização do código (proposta)

```
index.html, app.css, sw.js, manifest.json
js/  mapa.js (desenho e giro)  gps.js  rota.js (projeção, curvas, fora da rota)
     ritmo.js (puro: base, aprendizado, cansaço, paradas, faixa)
     esforco.js (puro)  descoberta.js (puro: trechos, junção)
     perfil.js  troca.js (pacote, QR, arquivo)  armazem.js (IndexedDB)  app.js
vendor/  bibliotecas de QR (MIT)
dados/   trilha.json, relevo.bin
ferramentas/  gerar-dados (script que monta dados/ a partir das fontes)
testes/  *.test.mjs (node --test), simulacao.mjs
```
Módulos ES nativos, sem build. Funções puras sem acesso a DOM, para rodar em Node.

## 8. Como provar que funciona

1. **Testes de unidade** (Node 22, `node --test`) para `ritmo`, `esforco`, `descoberta`, `rota`: casos de livro (Campbell em 0°, ±10°), encolhimento com poucos dados, detecção de parada, junção de duas gravações com desvio de 5 m (vira média) e de 40 m (vira separada).
2. **Simulação**: caminhadas sintéticas sobre a principal com ritmo verdadeiro conhecido (com cansaço e paradas, ruído de GPS de 5–15 m). Critério: depois de 3 km, o tempo real de chegada cai dentro da faixa mostrada em ≥ 80 % das amostras, e o erro mediano é < 10 %.
3. **No navegador** (painel do Claude e Chrome do computador): GPS falso percorrendo a rota; giro; modo avião (offline) com o service worker; troca de QR entre duas abas.
4. **No celular**: o teste `teste/` primeiro; depois uma volta curta perto de casa com o mapa e o Strava juntos; comparar.
5. **Revisão de código** antes de publicar cada etapa.

## 9. Deixado para quem constrói

- Cores, tipografia e detalhes visuais (contraste alto ao sol; alvos de toque ≥ 48 px).
- Valores finos de suavização e limiares, dentro das faixas acima.
- Escolha entre `lean-qr` e `qrcode-generator`; tamanho exato de cada QR.
- Marcação dos tipos de piso ao longo da principal.
- Fundo do mapa: hoje só linhas vetoriais. Se aparecer fonte de imagem com licença que permita guardar offline para uso pessoal, propor ao dono antes.
- Ordem de entrega (proposta): **M1** mapa novo (principal nova, alternativas, giro, GPS, offline, tema escuro) → **M2** previsão de chegada → **M3** descobertas → **M4** perfil → **M5** troca e grupo. Cada etapa publicada já é usável sozinha.

## 10. Respostas da revisão (decisões de quem escreveu, marcadas como tais)

- **Dados de origem** (decisão minha): copiados para `ferramentas/fontes/`:
  - `dados.json` (rotas do Google decodificadas com curvas, pontos e linhas OSM);
  - `road.json` (a via OSM sem classificação, 212 nós; os nós 142–153 são o trecho de cima da A9);
  - `osm.json` (Overpass da área);
  - `rota1_pts.json` e `rota2_pts.json`;
  - `anadem.json` e `cop.json` (grades 413 × 191 da área, passo ~30 m).
  
  O script de `ferramentas/` parte daí, sem baixar de novo.
- **Distância medida:** Rota A 9282 m − 191 m (troca da A9) + 289 m (travessia em reta) + 1035 m (Rota 2) ≈ **10,4 km só a ida**. Os "13 km" eram estimativa do dono e estão em aberto (§11). Simulação e bateria usam a medida.
- **Ritmo aprendido** (decisão minha): o celular mede o ritmo **de quem andou com ele**, que costuma ser o do grupo, preso ao mais lento.
  - Cada caminhada guarda seus multiplicadores, com o número de pessoas marcado no início ("sozinho / em 2 / em 3").
  - O ponto de partida da próxima previsão vem da caminhada mais recente com o mesmo número de pessoas; sem ela, vem do perfil do dono.
  - O perfil não trata esse ritmo como capacidade individual.
- **Teste do celular** (decisão minha): o plano não espera.
  - M1 e M2 não dependem dele, além do que já se sabe (tela acesa).
  - Se não houver `BarcodeDetector` e o leitor em JavaScript falhar no Brave, a troca por QR passa a ser recomendada só no Chrome, e o arquivo via Quick Share vira o caminho no Brave.
- **Repassar dados de outra pessoa** (decisão minha): permitido.
  - Cada registro leva o id do autor (o perfil que o gerou), o id do registro e a data.
  - O pacote leva tudo o que o celular conhece, inclusive o que recebeu de terceiros, e o mapa mostra "chegou por <apelido>".
  - "Dados chegaram de verdade" quer dizer: existe um registro cujo autor é aquela pessoa, gerado no celular dela.
  - Sem criptografia: confiança entre amigos. O histórico datado do perfil é o registro.

## 11. Respostas do dono (28/11)

- Data: a trilha é amanhã (29/11); dá para construir durante a noite.
- Volta pelo mesmo caminho da ida (Rota 1). Os "13 km" eram estimativa; vale a medida (~10,4 km por sentido).
- Tirar a caixa "cansa mais em subida forte".
- Chrome é a base.
