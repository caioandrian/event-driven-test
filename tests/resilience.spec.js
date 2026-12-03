const { test, expect, story } = require('./support/fixtures');

test.describe('Resiliência', () => {
  test('Notificação aparece também em outra aba aberta do navegador', story(
    'Ana está com o fórum aberto em duas abas. Carla responde ao tópico dela pela primeira aba.',
    'A segunda aba também mostra a notificação e a resposta, sem precisar recarregar.',
  ), async ({ app, page, context }) => {
    const otherTab = await context.newPage();
    await otherTab.goto('/#forum');
    await expect(otherTab.getByTestId('notif-badge')).toHaveText('0');

    await app.tab('forum');
    await page.getByTestId('forum-author').selectOption('Carla');
    await page.getByTestId('reply-input-t1').fill('Vi pela outra aba?');
    await page.getByTestId('reply-btn-t1').click();

    await expect(otherTab.getByTestId('notif-badge')).toHaveText('1');
    await expect(otherTab.getByTestId('replies-t1')).toContainText('Vi pela outra aba?');
  });

  test('Ações feitas sem internet são concluídas quando a conexão volta', story(
    'A internet cai e o cliente adiciona um produto ao carrinho; depois a conexão é restabelecida.',
    'Enquanto offline aparece um aviso e a ação fica em espera; ao reconectar, o carrinho passa a mostrar 1 item.',
  ), async ({ app, page, context }) => {
    await context.setOffline(true);
    await expect(page.getByTestId('offline-banner')).toBeVisible();

    await page.getByTestId('add-p1').click();
    await app.waitForEvent('AddToCartRequested', { status: 'QUEUED' });
    await expect(page.getByTestId('cart-count')).toHaveText('0');

    await context.setOffline(false);
    await app.waitForEvent('CartUpdated');
    await expect(page.getByTestId('cart-count')).toHaveText('1');
    await expect(page.getByTestId('offline-banner')).toBeHidden();
  });
});
