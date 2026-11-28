# Paridade OpenBot/MausBot → Whilo — varredura de features (verificada no código)

Data: 2026-11-26 · Método: leitura do código real em `whilo/app` + três linhagens locais.
Regra desta varredura: **fato verificado** = li o arquivo. **Asserção de doc** = só existe em
`docs/growth/MAUSBOT_ATUALIZACAO_RECOMENDACAO.md`, sem código em disco. Nunca tratar asserção como fato.

## 0) As três linhagens (não confundir)

| Linhagem | Caminho | Versão | Relação com o Whilo |
|---|---|---|---|
| **OpenMausBot (upstream do app)** | `/home/ryantheirreal/.openmausbot-work/OpenMausBot-main` | `openmausbot@0.1.145` | Ancestral direto. O Whilo é `whilo-pets@0.1.146` — **1 versão à frente**, não atrás. |
| **OpenBot (openbot.run)** | só o artefato de RE `app/reverse/openbot-run/` | — | Preview de marketing. A rail dele foi clonada. Não é o upstream do MausBot. |
| **Monorepo nightly-labs/openbot** | `/home/ryantheirreal/openbot` | `whilo@0.63.0` | Outro produto (SolidStart). **Não é update drop-in** do MausBot 0.1.x. |

**Fato:** o OpenMausBot **v0.1.146–0.1.167 não existe nesta máquina**. Toda melhoria atribuída ao
"0.1.167" (publish Netlify, live preview, −18%/−15% de tokens, findability de Settings, botão de
compactação) é **asserção de doc**, não código verificável. O archive citado pelo doc não existe mais.

## 1) Gaps reais, priorizados (código verificado)

### P0 — a rail que clonamos abre vazia em alguns modos (correção de contrato)

- **Fato:** `railItemShown()` (`SidebarRail.tsx:97`) filtra por `toolAllowedInMode`, e
  `sidebars` só montam a rail quando `advanced` é verdadeiro (`SidebarFooterNav.tsx:142`,
  `SidebarRail.tsx:212`). `applyModeToInterface()` força `advanced = (mode === "dots")`.
- **Consequência:** em Pets, a rail e o "Mais" não aparecem **por desenho** — a suíte
  (`SidebarFooterNav.test.ts`) **exige** que Simple/Pets fique vazio ("leaves no places in Simple mode's sidebar").
  Não é bug: é o contrato "Pets = calmo, Dots = completo".
- **Gap de fato:** `RAIL_PETS_ITEMS` (`rail-pins.ts:44`) existe para "o que Pets mantém disponível" mas é
  **código morto** — nenhum consumidor além do próprio teste. Ou ele vira o filtro real da rail de Pets,
  ou sai. Decidir antes de mexer.

### P0 — o "Mais" está no rodapé, mas o sheet de pin está correto (já resolvido)

Já corrigido nesta linhagem (clamp de viewport + scroll das linhas). Sem ação.

### P1 — telas que renderizam dados fabricados (stubs reais, não paridade)

Estão ligadas, mas com `App.tsx` passando **zero props** — logo mostram mock. Isto é dívida interna do
Whilo, não paridade com OpenBot:

| Tela | Arquivo | Prova |
|---|---|---|
| Tarefas | `tasks/TasksPage.tsx` | `tasks` sempre `[]`; composer sem handler. |
| Uso (página) | `usage/UsagePage.tsx` | `DEFAULT_METERS` fixo; "Manage plan" sem `onClick`. (A UI real está em `UsageSection.tsx`, em Settings.) |
| Biblioteca | `library/LibraryPage.tsx` | `DEFAULT_ITEMS` (6 fake); `onInstall` nunca passado. |
| Server Cloud | `server-cloud/ServerCloudPage.tsx` | `MOCK_SERVERS` (4 servidores fabricados); ações inertes. |
| Assistant do Workflows | `whilo-workflow/WorkflowsPage.tsx` | `onApply={() => undefined}` — as edições do assistente são descartadas. |

### P1 — Settings tem uma segunda superfície inerte

- **Fato:** `components/settings-tabs/` tem 11 abas, alcançáveis por `SettingsModal.tsx`, mas os
  primitivos são `useState` **locais** (`LocalSettingsRow.tsx`) — 10 de 11 abas descartam o estado.
- **Risco:** pior que não ter, porque parece real. Ou ligar ao store, ou remover a entrada.

### P1 — o que a rail do OpenBot mostra e o Whilo não

- **Créditos na rail:** o artefato (`sidebar-rail.md`, item 8) mostra `Credits: 1.799,5`. A
  `RAIL_CATALOG` do Whilo não tem item de créditos. Dado real existe (`plans/PlanCard.tsx`), não é surfaced.
- **Anéis de uso por provedor:** `openbot/packages/ui/.../PageRail.tsx` tem `UsageRings`; o Whilo usa só
  um ícone `usage: Gauge`. Dado existe em `PlanUsage.tsx` (`remainingPercent`, `fiveHour`, `weekly`).
- **Tópicos / CRM / Provedores:** o catálogo do menu do OpenBot os lista. No Whilo: **Tópicos** não existe;
  **CRM** só como conector; **Provedores** está dividido em settings (`engines`/`connections`).
  **Ressalva:** o artefato é 1 captura de um **preview de marketing** — podem ser vitrine. Não tratar como
  feature confirmada do upstream.

### P2 — diferenças de gesto vs. o produto de verdade

O artefato diz "o clique no `menuitemcheckbox` **fecha o menu**". O código do OpenBot de verdade
(`PageRail.tsx:253`) diz o **contrário**: "the pin … keeps the menu open". Clonamos o preview, não o
produto. Decidir qual gesto manter (o menu-aberto permite fixar vários de uma vez).

## 2) Não são gaps (correção honesta)

- **Live preview:** não há gap. O Whilo tem `HtmlFilePreview`, `browser-live.ts`, `ComputerPanel`.
- **Token reduction:** o Whilo já tem a maquinaria (`prompt-cache-prefix`, `cache-keepwarm`,
  `mcp-trim`, `tool-result-spill`, `delta-context`, `context-budget`). Sem o fonte 0.1.167, **nenhuma
  comparação é possível** — reportado como não verificável, não como gap.
- **Meetings:** ausente nos dois; provavelmente nunca existiu aqui.
- **Breadth:** o catálogo do Whilo (14 itens) já é **maior** que o do OpenBot (7). Não estamos "atrás".

## 3) Próximo movimento (menor risco, maior ROI)

1. Decidir `RAIL_PETS_ITEMS`: virar filtro real da rail de Pets **ou** deletar (é código morto hoje).
2. Ligar as 5 telas-stub ao store **ou** marcá-las como não prontas para venda (matemática real, sem mock).
3. Decidir o destino da segunda superfície de Settings (`settings-tabs/`): ligar ou remover a entrada.
4. Opcional, se quiser paridade com o OpenBot de verdade: levar **créditos** e **anéis de uso** para a rail
   (o dado já existe; falta só o componente).
