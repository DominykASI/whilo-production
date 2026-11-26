# PLANO — Rail estilo OpenBot no Whilo (pin/desafixar) + versão web

Aprovado por: **pendente** · Início: 2026-11-26 · **Status: CONCLUÍDO** (rail 1:1 validada ao vivo; web + linux + AppImage entregues)

## Próxima frente (objetivo maior do pedido: ir além do OpenBot)
- [x] Varredura de paridade de features OpenBot/MausBot → Whilo, decidindo reusar o que o MausBot já tem
      antes de construir. Resultado em `app/reverse/PARIDADE-OPENBOT-MAUSBOT.md` (fato verificado vs.
      asserção de doc; 5 telas-stub reais identificadas; upstream 0.1.167 **não existe em disco**).
- [ ] +30 melhorias/features tier S+ (3–20 linhas cada), no "Apps" design system (nunca o do marketplace).
- [x] Redesenhar o Marketplace no design system "Apps" (2026-11-26): tiles planos sem borda, `AppsSection`
      com ritmo 28px, tokens semânticos (`success`/`warning`/`danger`) no lugar de `emerald/red + dark:`,
      `useCaptionChrome` no header, glifo real em vez de quadrado de acento. `tsc -b` limpo, oxlint 0/0,
      63 testes verdes, validado ao vivo em `:4180?mode=dots` (Apps/Plugins/Experts/Bancos).

## Contexto (engenharia reversa já feita — verificada ao vivo)

Fonte: `https://openbot.run/app-preview`, capturado com mouse real via agent-browser.
Artefato: `app/reverse/openbot-run/sidebar-rail.md` + capturas em `app/reverse/openbot-run/shots/`.

**Contrato do OpenBot confirmado:**
- Rail esquerda de ícones (`.window-rail`, botões 36x36, passo 42px).
- Botão **"Mais"** abre `[role=menu]` com uma linha por app: `[role=menuitem]` (navega) + `[role=menuitemcheckbox] "Fixar X na barra"` com `aria-checked`.
- Fixar → app entra na rail na ordem do catálogo. Desafixar → sai. Persiste entre reloads. Clicar no pin fecha o menu.
- Catálogo do menu: **Fluxos de trabalho · Tópicos · Agenda · Uso · Biblioteca · Provedores · CRM**.
- Fixos fora do menu: Agentes (home) · Créditos · Loja · Ajuda · Configurações · Servidor.

## Problema atual do Whilo

`SidebarFooterNav` lista ferramentas **fixas** na seção "Ferramentas", sem catálogo/pin/persistência, e
filtradas por `advanced`/`dots` (causa do "congelado"/"zoado" relatado). Não há paridade com o OpenBot.

## Fase 1 — Rail + menu "Mais" + pin 1:1

- [x] Novo módulo `src/lib/rail-pins.ts`: catálogo de apps, leitura/gravação da lista fixada em
      `localStorage` (`whilo.railPins.v1`), hook `useRailPins()` com `useSyncExternalStore` (mesmo padrão
      de `sidebar-preferences.ts`), funções `pinRailItem`/`unpinRailItem`/`toggleRailItem`/`moveRailItem`.
- [x] Componente `src/components/SidebarRail.tsx` (+ `RailPinSheet`): menu ancorado no botão "Mais" com `role=menu`,
      linhas `menuitem` + `menuitemcheckbox "Fixar X na barra"` (aria-checked), ícone de alfinete
      rotacionado quando fixado. Fecha ao alternar.
- [x] Componente `src/components/SidebarRail.tsx`: rail de ícones dirigida por `useRailPins()`,
      com o botão "Mais" no fim do grupo de apps.
- [x] Catálogo do Whilo (id → label → ícone existente → superfície/ação):
      Fluxos de trabalho, Agenda, Tarefas, Quadro branco, Planilhas, Dados, Uso, Biblioteca, Planos,
      Marketplace, Server Cloud, Mapa da equipe, Automações, CRM.
- [x] Substituir a seção "Ferramentas" fixa pela rail na Sidebar (`Sidebar.tsx`), mantendo os
      `data-tour`/`data-sidebar-nav` para não quebrar o tour nem os testes.

## Fase 2 — Persistência, Pets/Dots e "bonito"

- [x] Dots = catálogo completo; Pets = rail mínima (apps essenciais: Agentes, Apps, Biblioteca, Planos,
      Marketplace, Arquivos). O pin funciona nos dois.
- [x] Acabamento premium: hover/elevação, ícones, tooltip, alfinete Pin/PinOff, animação
      (`useHeldMenuMotion` + `MENU_SHEET`/`MENU_ROW`), `:focus-visible`, `aria-checked`.
- [x] Remover o `{advanced && …}` que congelava a lista; a rail passa a ser a fonte de verdade.

## Fase 3 — Build, empacotar, instalar, validar ao vivo

- [x] `vite build` (heap 4 GB) → sincronizado `dist/` em `release/linux-unpacked/resources/ui`,
      `~/.local/opt/whilo/resources/ui` e `entrega/web`.
- [x] `electron-builder --linux AppImage --prepackaged release/linux-unpacked` → `entrega/linux`.
      Verificado: o AppImage embute a rail nova (`Apps na barra` em `resources/ui/assets/pt-br-*.js`).
- [x] `tsc -b` limpo + suíte direcionada vitest (rail, Sidebar*, whilo-mode): 133 verdes.
- [x] Ao vivo (agent-browser, app real em :4173?mode=dots): "Mais" abre o menu, desafixar Agenda
      tira da rail e grava em `whilo.railPins.v1`, reload mantém, re-fixar insere na ordem do catálogo.
      Corrigido bug real: o sheet abria abaixo da dobra e ficava inalcançável (clamp de viewport + scroll).

## Fase 4 — Versão web

- [x] Servir a mesma rail + pin na landing/app web (`entrega/web` regenerado de `dist/`): `index.html`
      (app), `pricing.html`, `rail.html`. Mesma rail, mesmo `whilo.railPins.v1`, mesma sessão/auth.

## Fase 5 — Loop de continuidade

- [x] Cron durável recorrente `2e04c5d1` retirado por pedido do Ryan (26/11 20:xx) — sem re-disparo automático.

## Restrições

- Máquina com 3.6 GB RAM: `tsc -p tsconfig.server.json` OOMa — usar `vite build` + `esbuild` como antes.
- Não mexer em identificadores legados (`com.whilo.pets`, chaves localStorage antigas) — quebra instalações.
- Marca: só "Whilo". Logos reais apenas.
