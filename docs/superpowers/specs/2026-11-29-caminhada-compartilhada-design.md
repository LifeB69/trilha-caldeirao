# Caminhada compartilhada (continuar no celular de outro) — projeto curto

Data: 2026-11-29. Pedido do dono (madrugada antes da trilha), desenho aprovado na conversa ("atualize o app com tudo isso").

## Por quê
O celular do dono descarrega rápido. Quando ele estiver acabando, um amigo lê o QR e **continua a mesma caminhada** no celular dele: mesmo ritmo aprendido, mesma ida/volta, mesmos avisos já dados, sem começar do zero. Depois, numa troca de volta, a continuação chega ao celular do dono e cada um fica com a caminhada inteira, ainda separando o que cada celular gravou.

## O que muda
1. **Pacote**: passa a levar também a caminhada **em andamento** do dono do celular (só a dele), com rastro afinado (um ponto a cada ≥ 10 m) e o estado (ritmo aprendido, paradas, cansaço, ida/volta, posição na rota, avisos já dados).
2. **Quem recebe**, depois de juntar os dados, procura uma caminhada em andamento de outra pessoa que ainda não continuou:
   - último ponto com menos de 2 h;
   - se este celular sabe onde está (GPS ligado), só oferece a até 300 m do último ponto recebido; se não sabe, oferece e diz que não conferiu a distância.
   - Diálogo **"Continuar a caminhada de X?"** → "Não" pergunta "Tem certeza?".
   - Se já houver caminhada aberta neste celular: aviso de que ela será **encerrada e guardada** (rastro, ritmo, descobertas) antes de continuar.
   - **"Continuar como quem?"**: com o meu perfil, ou como X (sem mostrar idade, peso, altura de X).
3. **A continuação** é uma caminhada nova deste celular (`autor` = este celular), com `continuacaoDe` = id da original, `origemAutor`, `comoQuem` ('eu' | 'origem') e `pessoaDe` (a pessoa a quem os números pertencem: eu, ou X). Começa com o estado da original e liga o GPS.
   - O mapa mostra o rastro da original (para ver o caminho já feito) somado ao novo.
   - A original recebida **não é alterada** (continua sendo de X); este celular só lembra que já a continuou.
4. **Grupo/ranking**: uma caminhada conta para `pessoaDe || autor`; uma caminhada em andamento recebida conta como terminada se existir continuação dela.
5. **Ajuda**: dica de bateria (modo avião com localização; Strava na lista de apps da economia máxima) e como passar a caminhada para outro celular.

## Não metas
- Sincronizar ao vivo os dois celulares (sem internet não há como).
- Juntar automaticamente original + continuação numa única linha (ficam ligadas por `continuacaoDe`).

## Riscos e cuidados
- A trilha é hoje: tudo com testes, simulação e revisão; versão nova só aplica com toque; `v1/` continua de reserva.
- Pacote maior: medir quantos QRs dá uma caminhada em andamento de ~10 km (meta ≤ 15).
