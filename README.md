# Trilha do Caldeirão

Mapa offline da trilha até o Caldeirão do Genipapo (Comercinho, MG): https://lifeb69.github.io/trilha-caldeirao/

Feito para o **Chrome do Android**. Funciona sem internet depois de aberto uma vez.

## Antes de sair (com internet)

1. Abra o link no Chrome e espere o aviso "Pronto: o mapa já funciona sem internet".
2. Menu ⋮ do Chrome → **Instalar app** (ou "Adicionar à tela inicial").
3. Abra pelo ícone, crie o perfil (Menu → Meu perfil) e permita a localização quando tocar em **GPS**.
4. Teste em modo avião: abra pelo ícone. Se aparecer "Nova versão do mapa", toque em **Usar agora** antes (com internet).
5. Para ver funcionando sem sair de casa: Menu → Ajuda → "abrir em modo simulação" (usa dados separados, não mistura com os reais).

## Na trilha

- **GPS** liga a gravação e mantém a tela acesa (com a tela apagada o navegador para o GPS). O Strava pode gravar em paralelo.
- **Seguir** centraliza em você. **Giro**: Norte → Caminhada → Bússola. **Ida/Volta**: no Caldeirão, mude para Volta.
- O painel mostra a próxima curva ou bifurcação (A1, A2…), a **chegada prevista com faixa** (aprende o ritmo de vocês, conta relevo, cansaço e paradas), quanto foi feito e quanto falta.
- Linha laranja: caminho. Laranja tracejado: travessia da fazenda (sem caminho conhecido). Cinza tracejado: rotas alternativas (passagem não confirmada). Azul claro: rotas descobertas. Vermelho: por onde você passou.
- Caminhos fora dos mapas viram **rotas descobertas** sozinhos; na volta, o mesmo caminho é ajustado pela média.

## Depois

- Menu → **Trocar dados com um amigo**: QR em sequência (câmera) ou arquivo (Quick Share/Bluetooth). Depois da primeira troca aparece **Grupo e ranking**.
- Menu → **Importar GPX (Strava)**: ensina o ritmo e procura caminhos novos.
- Menu → **Rotas descobertas**: renomear, usar como travessia da fazenda, exportar GPX.

Perfis, caminhadas e dados recebidos ficam **só no celular** (IndexedDB). Nada disso vem para este repositório.

## Para quem mexe no código

- Sem etapa de build: módulos ES em `js/` (`nucleo/` é lógica pura, `ui/` é interface); `sw.js` guarda tudo para uso offline (**subir `VERSAO` a cada publicação**).
- Testes: `npm test` (Node 22), incluindo uma simulação de 10 caminhantes fazendo ida e volta.
- Dados da trilha: `node ferramentas/gerar-dados.mjs` gera `dados/` a partir de `ferramentas/fontes/` (Google, OpenStreetMap, ANADEM).
- Projeto e pesquisa: `docs/`. Versões antigas: `v1/` (mapa 1) e `teste/` (teste do celular).
- Simulação no navegador: `?sim=1` (`&de=9000` começa adiante, `&desvio=1` sai da linha na fazenda).
