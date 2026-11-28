# Navegador, bússola e troca de dados sem internet

Pesquisa feita em 28/11/2026 (UTC) para o app de mapa de trilha offline (PWA no GitHub Pages, JavaScript puro, sem etapa de build).
Alvo: Brave e Chrome no Android (Galaxy A30s com Android 11, um Galaxy A 5G mais novo, um Xiaomi ou Motorola).

**Nada aqui foi testado em celular.** Tudo vem de documentação, issues e dados de compatibilidade. Onde escrevo "inferência", é dedução minha, sem fonte que confirme.

Legenda das fontes:

- **[aberta]**: abri a página, a issue ou o arquivo e li.
- **[trecho]**: vi só o trecho que aparece na busca; não abri.

---

## Resumo

| Recurso | Chrome Android | Brave Android |
|---|---|---|
| Geolocalização (GPS) | pergunta ao usuário | pergunta, como o Chrome (inferência; não achei nada contra) |
| `deviceorientation` / `deviceorientationabsolute` (bússola) | funciona sem pedir permissão (Chrome 50+) | **bloqueado por padrão, sem aviso**: os valores chegam `null`. O usuário precisa liberar "Sensores de movimento" nas configurações do site (desde a 1.94 dá para escolher "Perguntar") |
| Screen Wake Lock | Chrome 84+ | provável (é Chromium); não achei confirmação |
| Câmera (`getUserMedia`) | pergunta | pergunta; funciona |
| `BarcodeDetector` | Chrome 83+, **precisa do Google Play Services** | não achei nada específico; tratar como "talvez" e ter um leitor em JS de reserva |
| Web Share com arquivos | Chrome 76+ | provável (só é desligado nas janelas Tor); não testado |
| Instalar PWA | WebAPK (vira app de verdade) | **só atalho na tela inicial, sem WebAPK** |
| Web Share Target (receber arquivos pelo menu Compartilhar) | Chrome 76+, só com o app instalado | **não deve funcionar**, porque falta o WebAPK (inferência) |
| Service worker / cache offline | sim | sim |
| `navigator.storage.persist()` | sem diálogo: concede ou nega sozinho, por heurística | provavelmente igual; não verificado |
| `CompressionStream('deflate-raw')` | Chrome 103+ | provável (é Chromium) |
| Web Bluetooth | só central (cliente) | **desligado de forma global** |
| WebRTC | sim | sim; tem a opção "WebRTC IP handling policy" (o valor padrão não foi verificado) |

---

## 1. Brave no Android

### 1.1 Sensores de movimento e orientação (bússola)

O ponto mais importante para o app. **No Brave, por padrão, a bússola não funciona e a página não recebe nenhum aviso de erro.**

- Em 2021, a equipe do Brave explicou no fórum que desliga de propósito os sensores de movimento, porque eles podem ser usados para rastrear usuários. Na época não havia ajuste para o usuário. [aberta] https://community.brave.app/t/device-motion-data-accelerometer-gyro-not-available-on-android/292620
- Na issue brave-browser#30076 (aberta): o evento `deviceorientation` dispara uma vez, com `alpha`, `beta` e `gamma` iguais a `null`, e **nenhum pedido de permissão aparece**. Começa a funcionar quando o usuário liga *Configurações > Configurações do site > Sensores de movimento*. Um comentário avisa que `if (!window.DeviceOrientationEvent)` não detecta o problema, porque a interface existe. [aberta] https://github.com/brave/brave-browser/issues/30076
- Desde a versão 1.94.x (PR brave-core#37325, mesclada; issue #54884 fechada em 29/06/2026), o ajuste "Sensores" aceita **Permitir, Perguntar ou Bloquear**. O padrão continua sendo **Bloquear**. [aberta] https://github.com/brave/brave-core/pull/37325 e https://github.com/brave/brave-browser/issues/54884
- Efeito colateral: desde a 1.94.117, os sensores não funcionam na janela anônima, nem com a permissão liberada (#58776, aberta). [aberta] https://github.com/brave/brave-browser/issues/58776

**O que o app deve fazer:** depois de registrar o ouvinte, esperar cerca de 1 s. Se não chegar nenhum `alpha` diferente de `null`, mostrar a mensagem "No Brave: menu ⋮ > Configurações > Configurações do site > Sensores de movimento > Permitir (ou Perguntar)". Não usar o modo anônimo. Sem bússola, o mapa continua útil com a direção do GPS (`coords.heading`, que só vem quando a pessoa está andando).

### 1.2 Geolocalização

- Não achei nenhuma issue dizendo que o Brave bloqueia a geolocalização em celulares com Google Play Services. A issue #60125 fala de localização precisa quebrada **só em sistemas sem Google Play Services** (por exemplo, GrapheneOS), o que não é o caso dos aparelhos-alvo. [aberta] https://github.com/brave/brave-browser/issues/60125
- O GPS funciona sem internet. Sem rede, a primeira posição pode demorar mais, porque falta o A-GPS (conhecimento geral; não verifiquei em fonte).

### 1.3 Screen Wake Lock

- Chrome Android 84+ (dados MDN BCD 8.1.11). [aberta: arquivo `data.json` do pacote `@mdn/browser-compat-data`]
- Brave: não achei nada específico. As issues sobre "wake lock" falam de vídeo no Windows e no Linux. Como o Brave é Chromium, deve funcionar (inferência). Testar com `'wakeLock' in navigator` e um `try/catch` no `request('screen')`.

### 1.4 Câmera (`getUserMedia`)

- Funciona, com pedido de permissão. Um caso antigo de tela preta num leitor de QR foi corrigido no Brave 1.38 (#20616). [aberta] https://github.com/brave/brave-browser/issues/20616

### 1.5 `BarcodeDetector` (Shape Detection API)

- Chrome: "Barcode detection is available on macOS, ChromeOS, and Android" e "Google Play Services are required on Android". Ver se o construtor existe não basta: é preciso chamar `BarcodeDetector.getSupportedFormats()` e conferir se a lista tem `qr_code`. [aberta] https://developer.chrome.com/docs/capabilities/shape-detection
- BCD: Chrome Android 83+, Samsung Internet 13+, Firefox Android não tem. [aberta: BCD]
- Brave: nenhuma issue no GitHub com "BarcodeDetector" (busquei com `gh search issues`). **Não sei** se funciona. Por isso, sempre ter um leitor em JavaScript de reserva (seção 3).

### 1.6 Web Share Level 2 (com arquivos)

- BCD: `navigator.share` com `files`, Chrome Android 76+; `canShare`, Chrome Android 75+. [aberta: BCD]
- Brave: a issue #48770 desliga o `navigator.share()` **nas janelas Tor**, o que sugere que nas janelas normais ele fica ligado (inferência). [trecho, pelo título na busca do `gh`] https://github.com/brave/brave-browser/issues/48770

### 1.7 Instalar o PWA

- O Brave **não gera WebAPK**: "Adicionar à tela inicial" cria um atalho com o selo do Brave, e o app não aparece na gaveta de apps nem em Configurações > Apps. A issue está aberta desde 2018 (#7357), com o rótulo "Chromium/waiting upstream". [aberta] https://github.com/brave/brave-browser/issues/7357
- **Xiaomi (HyperOS):** um usuário viu "Adicionar à tela inicial" falhar em silêncio. O Brave mostra "adicionado", mas nenhum ícone aparece. A causa era o launcher padrão, que tinha saído da função "Home" depois de uma atualização do sistema. Resolve em *Configurações > Apps > Apps padrão > App da tela inicial*. A mensagem falsa de sucesso vem do Chromium (#62112, fechada). [aberta] https://github.com/brave/brave-browser/issues/62112
- O Chrome gera WebAPK (conhecimento geral; a #7357 descreve a diferença).

### 1.8 Service worker e `navigator.storage.persist()`

- O service worker e o Cache API funcionam no Brave como no Chromium. Não achei nenhuma issue contra.
- `persist()` no Chrome e na maioria dos Chromium: **não abre diálogo**. O navegador concede ou nega sozinho, olhando o engajamento com o site, se o site foi instalado ou está nos favoritos, e se tem permissão de notificação. Quando é negado, dá para tentar de novo depois. [aberta] https://web.dev/articles/persistent-storage
- Brave: não achei nada sobre `persist()`. Uma issue antiga (#12370, fechada) tratou de limitar e "embaralhar" o valor de `navigator.storage.estimate().quota`, contra fingerprinting. Então **não confiar no número da cota no Brave**. [aberta] https://github.com/brave/brave-browser/issues/12370
- Para o app: chamar `persist()` depois da instalação e mostrar o resultado (`persisted()`). Se der `false`, avisar que limpar os dados do navegador apaga os mapas baixados. Ter um botão "exportar meus dados" como seguro.

### 1.9 O que o Brave Shields pode quebrar

- **Proteção contra fingerprinting, no nível "Padrão":** altera de leve os pixels lidos de um `<canvas>`. Isso já quebrou bibliotecas que leem pixels (#27881, sobre o Konva.js). [aberta] https://github.com/brave/brave-browser/issues/27881. Um leitor de QR em JavaScript lê pixels do canvas (`getImageData`), então pode ler pior. Os leitores de QR têm correção de erro e devem tolerar o ruído, mas **isso não foi testado** (inferência). Se falhar: no ícone do leão, desligar o bloqueio de fingerprinting para o site.
- Bloqueio de anúncios e rastreadores: não afeta um site estático que serve tudo de `*.github.io`. **Não carregar bibliotecas de CDN**; copiar os arquivos para dentro do repositório (também é necessário para funcionar offline).
- Web Bluetooth: "Web Bluetooth API globally disabled" (#34941, aberta). [aberta] https://github.com/brave/brave-browser/issues/34941

---

## 2. Bússola no Chrome Android

### 2.1 Qual evento usar

- Desde o Chrome 50, `deviceorientation` dá ângulos **relativos** (vêm do acelerômetro e do giroscópio e começam num referencial arbitrário). Os ângulos **absolutos**, ligados ao norte e que dependem do magnetômetro, vêm no evento novo `deviceorientationabsolute`, em que `absolute` é sempre `true`. A recomendação é testar `'ondeviceorientationabsolute' in window` e, se não existir, usar `deviceorientation` e conferir `event.absolute`. [aberta] https://developer.chrome.com/blog/device-orientation-changes
- BCD: `deviceorientationabsolute` existe no Chrome Android 50+, no Samsung Internet 5+ e no Firefox Android 110+. [aberta: BCD]
- Especificação W3C "Device Orientation and Motion" (Candidate Recommendation Draft de 18/11/2026): `alpha` vai de 0 a 360, `beta` de −180 a 180, `gamma` de −90 a 90. `deviceorientationabsolute` precisa das permissões `accelerometer`, `gyroscope` e `magnetometer`. Existe `DeviceOrientationEvent.requestPermission(absolute)`, que no Chrome Android hoje concede sem perguntar e no iOS abre um diálogo. O evento `compassneedscalibration` **foi removido** da especificação. [aberta] https://www.w3.org/TR/orientation-event/
- MDN: o evento só funciona em contexto seguro (HTTPS). O GitHub Pages é HTTPS. [aberta] https://developer.mozilla.org/en-US/docs/Web/API/Window/deviceorientationabsolute_event

### 2.2 Rumo em graus

Com o celular **deitado** (tela para cima), a especificação diz que o rumo é `360 − alpha`, porque `alpha` cresce no sentido anti-horário. [aberta: W3C, seção de exemplos] Para corrigir a rotação da tela, some o ângulo da tela (fórmula deduzida por mim, **conferir no campo** girando o celular):

```js
function rumoDaTela(alpha) {
  const angTela = (screen.orientation && screen.orientation.angle) || 0;
  return (360 - alpha + angTela) % 360;   // 0 = norte, 90 = leste
}

function ligarBussola(cb) {
  const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
  let recebeu = false;
  addEventListener(ev, e => {
    if (e.alpha == null) return;            // Brave bloqueado devolve null
    if (ev === 'deviceorientation' && !e.absolute) return; // relativo não serve para norte
    recebeu = true;
    cb(rumoDaTela(e.alpha));
  });
  setTimeout(() => { if (!recebeu) cb(null); }, 1500); // null = mostrar aviso do Brave
}
```

- Com o celular **em pé** (apontando a câmera), `360 − alpha` erra bastante. A especificação traz a função `compassHeading(alpha, beta, gamma)` no apêndice de exemplos, para usar o celular inclinado. [aberta: W3C]
- **Suavizar** a leitura com média móvel, fazendo a média em seno e cosseno para não dar salto na passagem de 359° para 0°.
- **Norte magnético e norte verdadeiro:** o `alpha` absoluto segue o norte magnético (inferência pelo uso do magnetômetro). No Brasil, a declinação magnética passa de 20° em muitos lugares. Para alinhar com um mapa orientado pelo norte verdadeiro, somar a declinação do local (valor fixo por trilha, tirado de um modelo como o WMM do NOAA). **Não verifiquei** se o Chrome já corrige isso.

### 2.3 Precisão e calibração

- O magnetômetro sofre interferência de campos magnéticos próximos e pode disparar eventos com o celular parado. [aberta] https://developer.chrome.com/blog/device-orientation-changes
- Calibração: o gesto usado no Android é o "8 no ar" com o braço esticado, como o Google Maps pede. Carregar o celular ou passar perto de metal descalibra por um tempo. [trecho] https://blog.google/products/maps/always-know-which-way-youre-headed-with/ e guias de terceiros (How-To Geek, Asurion)
- A web **não informa a precisão** da bússola: não existe `accuracy`, e o evento de calibração foi removido. O app pode mostrar um botão "calibrar" que explica o 8. Também pode comparar com `coords.heading` do GPS quando a pessoa anda mais de cerca de 1 m/s e avisar se a diferença passar de uns 30° (heurística minha).
- Capas com ímã e suportes magnéticos estragam a leitura.

---

## 3. Passar dados entre celulares sem internet

### 3a. QR codes

**Capacidade** (calculada com as tabelas de correção de erro da biblioteca do Nayuki, `qrcodegen.ts`; os números de v40 batem com os valores conhecidos: 2953 / 2331 / 1663 / 1273 bytes) [aberta] https://github.com/nayuki/QR-Code-generator

| Versão (módulos) | Bytes L | Bytes M | Bytes Q | Bytes H | Alfanumérico M (caracteres → bytes em Base45) |
|---|---|---|---|---|---|
| 10 (57×57) | 271 | 213 | 151 | 119 | 311 → 206 |
| 15 (77×77) | 520 | 412 | 292 | 220 | 600 → 400 |
| 20 (97×97) | 858 | 666 | 482 | 382 | 970 → 646 |
| 25 (117×117) | 1273 | 997 | 715 | 535 | 1451 → 966 |
| 30 (137×137) | 1732 | 1370 | 982 | 742 | 1994 → 1328 |
| 40 (177×177) | 2953 | 2331 | 1663 | 1273 | 3391 → 2260 |

Recomendações:

- Usar QRs de **versão 15 a 20, correção M** (cerca de 400 a 650 bytes úteis cada). De tela para câmera, a leitura é muito mais confiável que na v40, que fica densa demais para câmera barata com reflexo na tela (opinião prática, não medida).
- **Codificação:** comprimir com `CompressionStream('deflate-raw')` e passar para **Base45** (RFC 9285) no modo alfanumérico do QR. Com isso só circula texto ASCII, o que evita o risco de o `rawValue` do `BarcodeDetector` (uma *string*) estragar bytes binários (risco inferido, não testado). O Base45 perde pouco para o modo byte: 2260 contra 2331 bytes na v40-M.
- `CompressionStream('deflate-raw')`: Chrome Android 103+ e Samsung Internet 20+ (BCD) [aberta]. Formatos aceitos: gzip, deflate, deflate-raw, brotli e zstd. Baseline "amplamente disponível" desde maio de 2023 (o construtor em geral; deflate-raw, ver o BCD). [aberta] https://developer.mozilla.org/en-US/docs/Web/API/CompressionStream/CompressionStream
- Quanto o JSON encolhe **não foi medido**. Ganha-se mais mandando só o que mudou desde a última troca, com chaves curtas e coordenadas como inteiros (lat×1e5, lon×1e5) em diferença para o ponto anterior.
- **Sequência de vários QRs:** cabeçalho curto `T1:3/7:` (id da transmissão, parte, total) e o emissor mostra os quadros em ciclo, um a cada 300–500 ms. O receptor guarda as partes num `Map` até ter todas, sem importar a ordem, e confere um CRC ou hash curto no fim. Códigos fonte (fountain codes, como os "UR" animados de carteiras de bitcoin) seriam melhores, mas exigem mais código. Para 2 a 10 quadros, o ciclo simples basta.

**Bibliotecas** (tamanhos medidos nos pacotes npm em 28/11/2026):

| Uso | Biblioteca | Licença | Tamanho | Observação |
|---|---|---|---|---|
| Gerar | **Nayuki QR-Code-generator** (`typescript-javascript/qrcodegen.ts`) | MIT | 41 KB de fonte TS, cerca de 12 KB com gzip | Muito correta e sem dependências. **Está em TypeScript**: precisa tirar os tipos uma vez (por exemplo `npx tsc` ou esbuild) e guardar o `.js` no repositório. Repositório ativo (último push em 19/11/2026) |
| Gerar | `qrcode-generator` (Kazuhiko Arase) 2.0.4 | MIT | `qrcode.mjs` com 52 KB, cerca de 11 KB com gzip | Já vem em JS (ESM), sem build |
| Gerar | `lean-qr` 2.7.4 | MIT | `index.mjs` com 6,9 KB, cerca de 3,6 KB com gzip | A menor; ESM direto |
| Ler | **`qr-scanner`** (Nimiq) 1.4.2 | MIT | 16 KB + worker de 44 KB (cerca de 6 + 10 KB com gzip) | Usa o `BarcodeDetector` nativo quando existe e cai para o próprio decodificador num worker quando não existe. Última versão de 11/2022 |
| Ler | `jsQR` 1.4.0 | Apache-2.0 | `dist/jsQR.js` com 257 KB sem minificar (cerca de 58 KB com gzip) | Simples e robusto, mas pesado e parado desde 2021 |
| Ler | `zxing-wasm` 3.1.8 | MIT | `zxing_reader.wasm` com 946 KB (cerca de 412 KB com gzip) + cerca de 43 KB de JS | O mais forte, mas pesado. Ativo (24/11/2026) |
| Ler | `barcode-detector` 3.2.5 | MIT | polyfill do `BarcodeDetector` sobre o zxing-wasm | Mesmo peso do zxing-wasm. Ativo |

Fontes: registro npm (`registry.npmjs.org/<pacote>`) e tarballs baixados e medidos. [aberta]

**Sugestão:** gerar com `lean-qr` ou `qrcode-generator` (sem build) e ler com `qr-scanner`. Copiar os arquivos para `vendor/` e pôr no cache do service worker.

### 3b. Web Share com arquivo e Quick Share

- **Enviar:** `navigator.canShare({files:[f]})` e depois `navigator.share({files:[f], title})`, com um arquivo `.json` ou `.gpx`. Abre o menu de compartilhar do Android, que oferece Quick Share, Bluetooth, WhatsApp e outros. Chrome Android 76+. [aberta: BCD]. Cuidado: o Chrome só aceita certos tipos de arquivo no share. Não confirmei se `.json` e `.gpx` estão na lista; se forem recusados, mandar como `text/plain` com extensão `.txt` (a testar).
- **Quick Share sem internet entre dois Android:**
  - Página do Android: "Quick Share works even without an internet connection" (usa Bluetooth). [aberta] https://www.android.com/articles/quick-share-on-android/
  - Ajuda do Google: Android 6+. Bluetooth ligado nos dois. **Localização ligada só no Android 12 ou anterior** (o A30s com Android 11 precisa). A tela de quem recebe precisa estar desbloqueada. Visibilidade "Todos por 10 minutos" para quem não está nos contatos. A ajuda **não diz** explicitamente que funciona offline entre Android; diz que precisa de internet só nas trocas com iPhone e Mac. [aberta] https://support.google.com/android/answer/9286773
  - Samsung: o **Wi-Fi precisa estar ligado** (o rádio) para usar o Quick Share. Não diz que precisa estar conectado a uma rede. Página atualizada em 24/03/2026. [aberta] https://www.samsung.com/ae/support/mobile-devices/quick-share-cannot-be-used-when-wi-fi-is-off-and-wi-fi-turns-on-when-setting-who-can-share-with-you-option/
  - Conclusão: **deve funcionar offline**, com Bluetooth, Wi-Fi (ligado, sem rede) e, no Android 11, Localização ligados. **Não testado** entre Samsung, Xiaomi e Motorola. Fontes de terceiros dizem que o pareamento é por Bluetooth e a transferência por Wi-Fi Direct. [trecho] gizmochina.com e androidauthority.com
- **Receber:**
  - O jeito universal é `<input type="file" accept=".json,.gpx,application/json">`: a pessoa abre o arquivo que chegou em *Arquivos > Downloads > Quick Share*. Funciona no Brave e no Chrome.
  - **Web Share Target** (o app aparece na lista do menu Compartilhar): exige o app **instalado**, `share_target` no manifesto com `method: "POST"`, `enctype: "multipart/form-data"` e `files`, e um service worker que intercepte o POST. [aberta] https://developer.chrome.com/docs/capabilities/web-apis/web-share-target. BCD: Chrome Android 76+ e Samsung Internet 12+. [aberta: BCD] No Brave, sem WebAPK, **provavelmente não aparece** (inferência: no Android, a entrada no menu Compartilhar vem do WebAPK instalado).

### 3c. Web Bluetooth

- **Confirmado: a página não pode ser periférico nem anunciar.** "allows websites, running in the Central role, to connect to remote GATT Servers". `requestLEScan` continua em "What's next". [aberta] https://developer.chrome.com/docs/capabilities/bluetooth
- Dois celulares com navegador não conseguem conversar por Web Bluetooth, porque nenhum dos dois pode fazer o papel de servidor. Além disso, no Brave o Web Bluetooth está desligado (#34941). **Descartar.**

### 3d. WebRTC com sinalização manual por QR, no hotspot de um dos celulares

- **Possível em tese, mas frágil.**
  - Sem servidor, a troca de oferta e resposta (SDP) tem que ser manual: A mostra um QR com a oferta, B lê e mostra um QR com a resposta, A lê. São duas leituras por par, e a espera pelo fim da coleta de candidatos ICE (sem "trickle"). [trecho] dev.to (manual SDP), videosdk.live, spec QWBP
  - O Chrome troca os IPs locais por nomes `.local` (mDNS) desde 2019, **exceto quando a página tem permissão de câmera ou microfone**. Nesse caso os IPs reais aparecem nos candidatos. [aberta] https://groups.google.com/g/discuss-webrtc/c/6stQXi72BEU/m/7qVwleLiBwAJ. Como o app já pede a câmera para ler o QR, isso ajuda (inferência).
  - Riscos: o Chrome está levando o WebRTC para trás da permissão "Acesso à rede local" (LNA). Em 2025 o WebRTC ainda não estava incluído, e não achei confirmação para 2026 [aberta] https://developer.chrome.com/blog/local-network-access. Um site da Qt cita a flag `#local-network-access-check-webrtc` [trecho]. O Brave tem a opção "WebRTC IP handling policy" (#29741), e não verifiquei o padrão no Android. O SDP tem cerca de 400 a 1000 bytes (cabe em 1 ou 2 QRs). Hotspot sem internet: alguns Android avisam "sem internet" e trocam para os dados móveis, o que pode tirar a rede do caminho.
- **Não vale a complexidade** para 2 ou 3 pessoas. O próprio QR já leva os dados. Fica como ideia futura, para arquivos grandes (fotos).

---

## 4. Recomendação para 2 ou 3 amigos que se encontram nas paradas

1. **Principal: "Trocar por QR"**, sem rede, sem pareamento, igual no Brave e no Chrome.
   - Cada celular guarda os seus registros (pontos, notas, trilha gravada) com id único e hora. O botão **Mostrar** gera os QRs do que é novo desde a última troca com aquela pessoa, em JSON compacto, comprimido com deflate-raw e codificado em Base45, em QRs v15–20 M que se repetem em ciclo. O botão **Ler** abre a câmera, junta os quadros, confere o CRC e **mescla** os dados: união por id, e em caso de conflito vale a edição mais recente.
   - Com 3 pessoas: A lê B, B lê C, C lê A. Ou um faz de "central": lê os dois e depois mostra o resultado. Cerca de 1 minuto por parada.
   - Leitura com `BarcodeDetector` quando `getSupportedFormats()` incluir `qr_code`; senão `qr-scanner`, que já faz isso sozinho.
2. **Reserva para volumes grandes** (trilha inteira, fotos): **"Exportar arquivo"** com Web Share, e a pessoa escolhe Quick Share no menu. Quem recebe usa **"Importar arquivo"** (`<input type=file>`). Lembrar: Bluetooth + Wi-Fi (ligado) + Localização (no Android 11) e tela desbloqueada.
3. **Descartar:** Web Bluetooth (impossível) e WebRTC (frágil demais).
4. **Avisos no app para o Brave:** liberar "Sensores de movimento" para ter bússola (com detecção automática do `null`). Não usar a janela anônima. O PWA no Brave é só um atalho e não aparece no "Compartilhar". Se a leitura do QR falhar, desligar o bloqueio de fingerprinting do Shields para o site. Para quem puder escolher, **sugerir o Chrome para instalar o app**.

### O que falta testar no celular

- Brave: `BarcodeDetector.getSupportedFormats()`, `wakeLock`, `navigator.share({files})`, `persist()` e a leitura de QR com o fingerprinting no padrão.
- Quick Share sem internet entre Samsung e Xiaomi ou Motorola, com o modo avião ligado e depois Bluetooth e Wi-Fi religados.
- O sinal de `screen.orientation.angle` na fórmula do rumo, com o celular na horizontal.
- Os tipos de arquivo aceitos por `navigator.canShare` (`.json` e `.gpx`).
