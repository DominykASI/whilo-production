# OpenBot (openbot.run) — Sidebar Rail & Pin/Unpin (captura ao vivo)

Fonte: `https://openbot.run/app-preview` (iframe da landing), capturado em 2026-11-26 via agent-browser.
Método: inspeção do DOM real + interação de mouse real (down/up), com verificação de re-render.

## Estrutura real da rail esquerda

Container: `.window-rail` — 36x36px por botão, espaçamento vertical de 42px, coluna fixa à esquerda.

Itens iniciais (12 botões, ordem exata):

| # | Label | Classe | Papel |
|---|-------|--------|-------|
| 1 | Agentes | `ui-button win` | app fixo (não removível) |
| 2 | Fluxos de trabalho | `ui-button win` | app fixável |
| 3 | Tópicos | `ui-button win` | app fixável |
| 4 | Uso | `ui-button win` | app fixável |
| 5 | Biblioteca | `ui-button win` | app fixável |
| 6 | CRM | `ui-button win` | app fixável |
| 7 | **Mais** | `window-rail-button` | abre o menu de fixar/desafixar |
| 8 | Credits: 1.799,5 credits | `ui-button win` | indicador de créditos |
| 9 | Loja | `ui-button win` | loja |
| 10 | Ajuda | `window-rail-button` | ajuda |
| 11 | Configurações | `ui-button win` | configurações |
| 12 | Abrir menu do servidor OpenBot team | `window-rail-server` | seletor de servidor |

## O menu "Mais" (o mecanismo de pin)

Ao clicar em **Mais**, abre `[role=menu]` (236px de altura, sem scroll) com uma linha por app e um
toggle de pin à direita de cada linha:

```
[role=menuitem]          "Fluxos de trabalho"   [role=menuitemcheckbox] "Fixar Fluxos de trabalho na barra" aria-checked=true
[role=menuitem]          "Tópicos"              [role=menuitemcheckbox] "Fixar Tópicos na barra"            aria-checked=true
[role=menuitem]          "Agenda"               [role=menuitemcheckbox] "Fixar Agenda na barra"             aria-checked=false
[role=menuitem]          "Uso"                  [role=menuitemcheckbox] "Fixar Uso na barra"                aria-checked=true
[role=menuitem]          "Biblioteca"           [role=menuitemcheckbox] "Fixar Biblioteca na barra"         aria-checked=true
[role=menuitem]          "Provedores"           [role=menuitemcheckbox] "Fixar Provedores na barra"         aria-checked=false
[role=menuitem]          "CRM"                  [role=menuitemcheckbox] "Fixar CRM na barra"                aria-checked=true
```

Catálogo completo do menu: **Fluxos de trabalho · Tópicos · Agenda · Uso · Biblioteca · Provedores · CRM**

O ícone do toggle é um alfinete (pin) — vertical/riscado quando solto, inclinado quando fixado.

## Comportamento observado (verificado)

1. **Fixar**: `aria-checked=false` -> clique no pin -> `aria-checked=true` e o app **entra na rail**,
   na posição da ordem do catálogo. Ex.: fixar Agenda inseriu "Agenda" entre "Tópicos" e "Uso".
2. **Desafixar**: `aria-checked=true` -> clique no pin -> o app **sai da rail**.
3. O item de menu (`menuitem`) **navega** para o app; o pin (`menuitemcheckbox`) **só alterna a fixação**.
4. O clique no `menuitemcheckbox` **fecha o menu** (um app por gesto).
5. A fixação **persiste** entre reloads (localStorage do app).
6. **Agentes** é a home e não aparece no menu — não é desafixável.

## Geometria do menu (para clonar)

- Linha: 32px de altura, app label à esquerda (x=60, w=166), pin à direita (x=226, w=32).
- Espaçamento entre linhas: 32px.
- Menu ancorado em x≈52, logo à direita do botão Mais (y≈294-330).

## Diferença crítica vs. a sidebar atual do Whilo

O Whilo hoje: `SidebarFooterNav` lista ferramentas **fixas** dentro de uma seção "Ferramentas", sem
controle do usuário. Não há catálogo, não há pin, não há persistência de escolha, e o conjunto é
filtrado por `advanced`/`dots` (por isso "congelou" e ficou "zoado").

OpenBot: rail de ícones + **catálogo de apps com pin individual persistido**. É esse contrato que
precisa ser clonado.