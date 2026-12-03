# Template — Testes Orientados a Eventos (Playwright)

[![Deploy no GitHub Pages](https://github.com/caioandrian/event-driven-test/actions/workflows/pages.yml/badge.svg)](https://github.com/caioandrian/event-driven-test/actions/workflows/pages.yml)
[![Testes Playwright](https://github.com/caioandrian/event-driven-test/actions/workflows/tests.yml/badge.svg)](https://github.com/caioandrian/event-driven-test/actions/workflows/tests.yml)
[![Licença: MIT](https://img.shields.io/github/license/caioandrian/event-driven-test)](LICENSE)

**🔗 Demo ao vivo:** https://caioandrian.github.io/event-driven-test/ · [Relatório Playwright](https://caioandrian.github.io/event-driven-test/#playwright)

Demo funcional de **Event-Driven Testing** com 3 mini-apps em abas (🛒 Loja, 🏦 Banco, 💬 Fórum).
Não há servidor nem banco: o "backend" é um **broker de eventos mock** em JS e o estado vive no **localStorage**,
zerado antes de cada teste.

## Como rodar

```bash
npm install
npx playwright install chromium
npm test              # roda a suíte
npm run test:flaky    # roda 5x cada teste para detectar flakiness
npm run test:ui       # modo interativo
npm start             # abre o app em http://localhost:5173 (painel lateral mostra o log de eventos)
```

## Arquitetura

```
app/js/core/store.js     "BD" mock no localStorage (estado + log de eventos) + reset
app/js/core/eventBus.js  Broker mock: entrega assíncrona com latência aleatória, dedupe por eventId,
                         correlationId/causationId, fila offline
app/js/shop.js           AddToCart -> CartUpdated | OrderCreated -> Payment/Stock/Email -> OrderConfirmed|OrderRejected
app/js/bank.js           TransferRequested -> BalanceDebited -> BalanceCredited -> TransferCompleted | TransferFailed
app/js/forum.js          ReplyAdded -> NotificationRaised|NotificationSkipped, LikeToggled, UserTyping, PostCreated
app/js/app.js            UI reativa + hooks de teste: window.__bus, __events(), __state(), __resetApp()
tests/support/fixtures.js Fixture `app`: reset do ambiente + waitForEvent (polling) + publish (injeção de eventos)
```

## O ciclo em cada teste

```js
await page.getByTestId('add-p1').click();          // 1. Gatilho
await app.waitForEvent('CartUpdated');             // 2. Processamento assíncrono (expect.poll, sem sleep)
await expect(page.getByTestId('cart-count')).toHaveText('1'); // 3. Verificação
```

## Mapa cenário → conceito

| Spec | Cenário | Conceito demonstrado |
|---|---|---|
| shop | AddToCart atualiza badge | Evento de UI → mudança de estado |
| shop | Checkout com mesmo correlationId | Rastreabilidade, consumidores paralelos |
| shop | Produto sem estoque → OrderRejected | Caminho de falha / compensação |
| shop | Clique duplo em Finalizar | Idempotência na interface |
| bank | Transferência válida em ordem causal | Saga + ordem de eventos |
| bank | Saldo insuficiente | Evento de falha sem efeitos colaterais |
| bank | Mesmo transferId 2x | Idempotência de negócio |
| bank | Mesmo eventId reentregue | Dedupe do broker (at-least-once) |
| bank | Débito sem requisição | Evento fora de ordem rejeitado |
| forum | Resposta gera notificação | Tempo real |
| forum | Autor responde a si mesmo | Asserção negativa via evento terminal (`NotificationSkipped`) |
| forum | Cliques rápidos em curtir | Consistência sob eventos concorrentes |
| forum | "digitando..." some | Eventos com expiração/timeout |
| resilience | Notificação em outra aba | Propagação via `storage` event |
| resilience | Offline → fila → reconecta | Resiliência a perda de conexão |

## Boas práticas aplicadas

- **Sem `waitForTimeout`**: só asserções com auto-retry e `expect.poll`.
- **Ambiente limpo**: a fixture chama `__resetApp()` e recarrega a página antes de cada teste.
- **Asserções negativas determinísticas**: em vez de "esperar e ver que nada aconteceu", o sistema emite um evento terminal que o teste aguarda.
- **Latência aleatória** no broker para expor dependências de ordem — rode `npm run test:flaky`.
- **Para adaptar a um sistema real**: troque `window.__bus.publish` por um produtor real (Kafka/RabbitMQ via Testcontainers) e `__events()` por um consumidor de teste — o formato dos specs continua o mesmo.

## Aba "Playwright" (relatório da suíte)

A 4ª aba do app mostra o relatório da **última execução completa** da suíte: resultado geral, totais
(passaram / falharam) e cada caso de teste em um item recolhível com:

- **O que foi testado**, **Resultado esperado** e **Resultado obtido** — em linguagem de negócio;
- "Detalhes técnicos" (arquivo, erro bruto) em um segundo nível recolhível.

Como funciona:

1. Cada teste declara sua descrição com `story('o que foi testado', 'resultado esperado')` ([tests/support/fixtures.js](tests/support/fixtures.js)).
2. O reporter [tests/support/json-summary-reporter.js](tests/support/json-summary-reporter.js) grava `app/report/results.json`.
   Em caso de falha, ele traduz o erro do Playwright para "Esperava-se X, mas o sistema apresentou Y".
3. A aba lê esse arquivo ([app/js/report.js](app/js/report.js)). Botão **↻ Recarregar** busca a versão mais nova.

Fluxo de atualização:

```bash
npm test                                   # suíte completa -> regenera app/report/results.json
git add app/report/results.json && git commit -m "chore: atualiza report" && git push   # publica no remoto
```

Execuções parciais (`npx playwright test tests/bank.spec.js`, `--grep`, `--repeat-each`) **não** sobrescrevem o report.

## Licença

Distribuído sob a licença MIT. Veja [LICENSE](LICENSE).
