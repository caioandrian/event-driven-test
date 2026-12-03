// Fixture `app`: garante ambiente limpo (reset do localStorage) e expõe helpers
// para o ciclo Trigger -> Processamento assíncrono -> Assertion.
const base = require('@playwright/test');
const { expect } = base;

class EventDrivenApp {
  constructor(page) {
    this.page = page;
  }

  async open(tab = 'shop') {
    await this.page.goto(`/#${tab}`);
    await this.page.evaluate(() => window.__resetApp()); // reset: ambiente limpo
    await this.page.reload(); // zera também o estado em memória do bus
  }

  tab(name) {
    return this.page.getByTestId(`tab-${name}`).click();
  }

  /** Log completo do broker mock. */
  events() {
    return this.page.evaluate(() => window.__events());
  }

  async eventsOf(type, { correlationId, status = 'DELIVERED' } = {}) {
    return (await this.events()).filter(
      (e) => e.type === type && e.status === status && (!correlationId || e.correlationId === correlationId),
    );
  }

  /**
   * Polling (nunca sleep): espera até o evento aparecer no log.
   * Retorna o primeiro evento encontrado.
   */
  async waitForEvent(type, { correlationId, status = 'DELIVERED', count = 1, timeout = 5000 } = {}) {
    let found = [];
    await expect
      .poll(async () => (found = await this.eventsOf(type, { correlationId, status })).length, {
        message: `aguardando ${count}x evento "${type}" [${status}]${correlationId ? ` corr=${correlationId}` : ''}`,
        timeout,
      })
      .toBeGreaterThanOrEqual(count);
    return found[0];
  }

  /** Injeta um evento direto no broker (simula outro serviço/produtor). */
  publish(type, payload, meta = {}) {
    return this.page.evaluate(([t, p, m]) => window.__bus.publish(t, p, m), [type, payload, meta]);
  }

  state() {
    return this.page.evaluate(() => window.__state());
  }
}

exports.test = base.test.extend({
  app: async ({ page }, use) => {
    const app = new EventDrivenApp(page);
    await app.open();
    await use(app);
  },
});
exports.expect = expect;

/**
 * Descrição em linguagem de negócio, exibida na aba "Playwright".
 * Uso: test('título', story('o que foi testado', 'resultado esperado'), async (...) => {})
 */
exports.story = (tested, expected) => ({
  annotation: [
    { type: 'testado', description: tested },
    { type: 'esperado', description: expected },
  ],
});
