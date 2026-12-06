// Suíte de PARIDADE: os mesmos 15 cenários, com as mesmas ações e verificações das versões
// Cypress (cypress_web_nativo/cypress/paridade) e Robot (robot_framework/teste_demo), rodando
// contra a MESMA página (robot_framework/app servida em http://localhost:5173).
// Usada só no comparativo de desempenho do portfólio: npx playwright test -c playwright.paridade.config.js
const { test, expect } = require('@playwright/test');

const MOCKS = {
  'accounts-baixo-saldo': { alice: 20, bob: 0 },
  'posts-do-bruno': [
    { id: 't1', title: 'Post da Ana', author: 'Ana', replies: [], likes: 0, liked: false },
    { id: 't2', title: 'Post do Bruno', author: 'Bruno', replies: [], likes: 2, liked: false },
  ],
};

// Equivalente ao cy.visitDemo / "Abrir demo": mocks opcionais da API e espera a carga inicial.
async function abrirDemo(page, path = '/', mocks = {}) {
  for (const [recurso, fixture] of Object.entries(mocks)) {
    await page.route(`**/api/${recurso}.json`, (route) => route.fulfill({ json: MOCKS[fixture] }));
  }
  await page.goto(path);
  await expect.poll(() => page.evaluate(() => (window.__apiCalls || []).length)).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('api-status')).toBeHidden();
}

const eventos = (page, type, status = 'DELIVERED', correlationId) => page.evaluate(
  ([t, s, c]) => window.__events().filter((e) => e.type === t && e.status === s && (!c || e.correlationId === c)),
  [type, status, correlationId]);

async function aguardarEvento(page, type, { status = 'DELIVERED', correlationId, count = 1 } = {}) {
  let found = [];
  await expect.poll(async () => (found = await eventos(page, type, status, correlationId)).length,
    { timeout: 5000 }).toBeGreaterThanOrEqual(count);
  return found[0];
}

const publicar = (page, type, payload, meta = {}) =>
  page.evaluate(([t, p, m]) => window.__bus.publish(t, p, m), [type, payload, meta]);

async function transferir(page, from, to, valor) {
  await page.getByTestId('tx-from').selectOption(from);
  await page.getByTestId('tx-to').selectOption(to);
  await page.getByTestId('tx-amount').fill(String(valor));
  await page.getByTestId('transfer-btn').click();
}

test.describe('Loja', () => {
  test('adiciona produtos ao carrinho e atualiza o contador', async ({ page }) => {
    await abrirDemo(page);
    await expect(page.getByTestId('cart-empty')).toBeVisible();
    await page.getByTestId('add-p1').click();
    await page.getByTestId('add-p1').click();
    await page.getByTestId('add-p3').click();
    await expect(page.getByTestId('cart-count')).toHaveText('3');
    await expect(page.getByTestId('cart-item-p1')).toContainText('Camiseta × 2');
    await expect(page.getByTestId('cart-item-p3')).toContainText('Boné × 1');
  });

  test('rejeita pedido de produto sem estoque', async ({ page }) => {
    await abrirDemo(page);
    await page.getByTestId('add-p2').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
    await page.getByTestId('checkout-btn').click();
    await expect(page.getByTestId('order-status')).toHaveText('REJECTED');
    await expect(page.getByTestId('order')).toContainText('Estoque indisponível');
  });

  test('clique duplo em "Finalizar compra" não gera pedido duplicado', async ({ page }) => {
    await abrirDemo(page);
    await page.getByTestId('add-p3').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
    await page.getByTestId('checkout-btn').dblclick();
    await aguardarEvento(page, 'OrderConfirmed');
    expect(await eventos(page, 'OrderCreated')).toHaveLength(1);
    await expect(page.getByTestId('order')).toHaveCount(1);
  });
});

test.describe('Banco', () => {
  test('transfere entre contas e atualiza os saldos', async ({ page }) => {
    await abrirDemo(page, '/#bank');
    await transferir(page, 'alice', 'bob', 200);
    await expect(page.getByTestId('transfer-status')).toHaveText('COMPLETED');
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 800');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 700');
  });

  test('falha por saldo insuficiente', async ({ page }) => {
    await abrirDemo(page, '/#bank', { accounts: 'accounts-baixo-saldo' });
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 20');
    await transferir(page, 'alice', 'bob', 100);
    await expect(page.getByTestId('transfer-status')).toHaveText('FAILED');
    await expect(page.getByTestId('transfer')).toContainText('Saldo insuficiente');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 0');
  });

  test('a mesma transferência enviada duas vezes só é cobrada uma vez', async ({ page }) => {
    await abrirDemo(page, '/#bank');
    const payload = { transferId: 'tx-dup', from: 'alice', to: 'bob', amount: 100 };
    await publicar(page, 'TransferRequested', payload, { correlationId: 'tx-dup' });
    await publicar(page, 'TransferRequested', payload, { correlationId: 'tx-dup' });
    await aguardarEvento(page, 'TransferCompleted', { correlationId: 'tx-dup' });
    await aguardarEvento(page, 'TransferIgnored', { correlationId: 'tx-dup' });
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 900');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 600');
  });

  test('mensagem reentregue pela infraestrutura é descartada', async ({ page }) => {
    await abrirDemo(page, '/#bank');
    const payload = { transferId: 'tx-redeliver', from: 'alice', to: 'bob', amount: 50 };
    const evt = await publicar(page, 'TransferRequested', payload);
    await publicar(page, 'TransferRequested', payload, { eventId: evt.eventId, correlationId: evt.correlationId });
    await aguardarEvento(page, 'TransferRequested', { status: 'DUPLICATE_IGNORED' });
    await aguardarEvento(page, 'TransferCompleted');
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 950');
    expect(await eventos(page, 'TransferIgnored')).toHaveLength(0);
  });

  test('crédito sem uma transferência correspondente é bloqueado', async ({ page }) => {
    await abrirDemo(page, '/#bank');
    await publicar(page, 'BalanceDebited', { transferId: 'tx-ghost', to: 'bob', amount: 999 });
    const rejeitado = await aguardarEvento(page, 'EventRejected');
    expect(rejeitado.payload.transferId).toBe('tx-ghost');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 500');
  });
});

test.describe('Fórum', () => {
  test('publica um novo tópico', async ({ page }) => {
    await abrirDemo(page, '/#forum');
    await page.getByTestId('forum-author').selectOption('Carla');
    await page.getByTestId('post-title').fill('Dúvida sobre Playwright');
    await page.getByTestId('new-post-btn').click();
    const post = page.locator('[data-test^="post-"]').filter({ has: page.locator('[data-test^="post-title-"]', { hasText: 'Dúvida sobre Playwright' }) });
    await expect(post.locator('[data-test^="post-author-"]')).toHaveText('por Carla');
    await expect(page.getByTestId('post-title')).toHaveValue('');
  });

  test('notifica a Ana quando outra pessoa responde o post dela', async ({ page }) => {
    await abrirDemo(page, '/#forum', { posts: 'posts-do-bruno' });
    await page.getByTestId('forum-author').selectOption('Bruno');
    await page.getByTestId('reply-input-t1').fill('Boa!');
    await page.getByTestId('reply-btn-t1').click();
    await expect(page.getByTestId('replies-t1')).toContainText('Bruno: Boa!');
    await expect(page.getByTestId('notif-badge')).toHaveText('1');
    await page.getByTestId('read-notifications').click();
    await expect(page.getByTestId('notif-badge')).toHaveText('0');
  });

  test('não notifica quando a Ana responde o próprio post', async ({ page }) => {
    await abrirDemo(page, '/#forum', { posts: 'posts-do-bruno' });
    await page.getByTestId('forum-author').selectOption('Ana');
    await page.getByTestId('reply-input-t1').fill('Atualizando');
    await page.getByTestId('reply-btn-t1').click();
    await expect(page.getByTestId('replies-t1')).toContainText('Ana: Atualizando');
    await expect(page.locator('[data-test="log-row"][data-event="NotificationSkipped"]').first()).toBeAttached();
    await expect(page.getByTestId('notif-badge')).toHaveText('0');
  });

  test('cliques rápidos em "curtir" terminam com a contagem correta', async ({ page }) => {
    await abrirDemo(page, '/#forum');
    await page.getByTestId('like-t1').click();
    await page.getByTestId('like-t1').click();
    await page.getByTestId('like-t1').click();
    await aguardarEvento(page, 'LikeToggled', { count: 3 });
    await expect(page.getByTestId('like-t1')).toHaveText('❤ 1');
    await expect(page.getByTestId('like-t1')).toHaveAttribute('aria-pressed', 'true');
  });

  test('aviso "está digitando..." aparece e desaparece sozinho', async ({ page }) => {
    await abrirDemo(page, '/#forum');
    await publicar(page, 'UserTyping', { user: 'Carla' });
    await expect(page.getByTestId('typing')).toHaveText('Carla está digitando...');
    await expect(page.getByTestId('typing')).toBeHidden({ timeout: 5000 });
  });
});

test.describe('Resiliência', () => {
  test('enfileira eventos offline e processa ao reconectar', async ({ page }) => {
    await abrirDemo(page);
    await page.evaluate(() => window.__bus.setOffline(true));
    await expect(page.getByTestId('offline-banner')).toBeVisible();
    await page.getByTestId('add-p1').click();
    await expect(page.locator('[data-test="log-row"].st-QUEUED').first()).toBeAttached();
    await expect(page.getByTestId('cart-count')).toHaveText('0');
    await page.evaluate(() => window.__bus.setOffline(false));
    await expect(page.getByTestId('offline-banner')).toBeHidden();
    await expect(page.getByTestId('cart-count')).toHaveText('1');
  });

  test('notificação aparece também em outra aba aberta do navegador', async ({ page, context }) => {
    await abrirDemo(page, '/#forum');
    const outraAba = await context.newPage();
    await outraAba.goto('/#forum');
    await expect(outraAba.getByTestId('notif-badge')).toHaveText('0');
    await page.getByTestId('forum-author').selectOption('Carla');
    await page.getByTestId('reply-input-t1').fill('Vi pela outra aba?');
    await page.getByTestId('reply-btn-t1').click();
    await expect(outraAba.getByTestId('notif-badge')).toHaveText('1');
    await expect(outraAba.getByTestId('replies-t1')).toContainText('Vi pela outra aba?');
  });
});
