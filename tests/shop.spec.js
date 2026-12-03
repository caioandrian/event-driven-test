const { test, expect, story } = require('./support/fixtures');

test.describe('Loja virtual', () => {
  test('Adicionar produto atualiza o contador do carrinho', story(
    'O cliente clica em "Adicionar" no produto Camiseta.',
    'O ícone do carrinho passa a mostrar 1 item, sem recarregar a página.',
  ), async ({ app, page }) => {
    await page.getByTestId('add-p1').click();                          // Gatilho
    await app.waitForEvent('CartUpdated');                              // Processamento assíncrono
    await expect(page.getByTestId('cart-count')).toHaveText('1');      // Verificação
  });

  test('Finalizar compra aciona pagamento, estoque e e-mail do mesmo pedido', story(
    'O cliente compra uma Camiseta. O pedido é repassado aos serviços de pagamento, estoque e e-mail, todos identificados pelo mesmo número de rastreio.',
    'Pagamento aprovado, estoque reservado, e-mail enfileirado, pedido CONFIRMADO e estoque da Camiseta reduzido de 10 para 9.',
  ), async ({ app, page }) => {
    await page.getByTestId('add-p1').click();
    await page.getByTestId('checkout-btn').click();

    const created = await app.waitForEvent('OrderCreated');
    const correlationId = created.correlationId;
    for (const type of ['PaymentProcessed', 'StockReserved', 'EmailQueued', 'OrderConfirmed']) {
      const evt = await app.waitForEvent(type, { correlationId });
      expect(evt.correlationId).toBe(correlationId);
    }
    await expect(page.getByTestId('order-status')).toHaveText('CONFIRMED');
    await expect(page.getByTestId('stock-p1')).toHaveText('Estoque: 9');
  });

  test('Pedido com produto esgotado é recusado sem mexer no estoque', story(
    'O cliente tenta comprar uma Camiseta junto com uma Caneca que está esgotada.',
    'O pedido é RECUSADO por "Estoque indisponível" e o estoque da Camiseta continua 10.',
  ), async ({ app, page }) => {
    await page.getByTestId('add-p1').click();
    await page.getByTestId('add-p2').click();
    await expect(page.getByTestId('cart-count')).toHaveText('2');
    await page.getByTestId('checkout-btn').click();

    const rejected = await app.waitForEvent('OrderRejected');
    expect(rejected.payload.reason).toBe('Estoque indisponível');
    await expect(page.getByTestId('order-status')).toHaveText('REJECTED');
    await expect(page.getByTestId('stock-p1')).toHaveText('Estoque: 10');
  });

  test('Clique duplo em "Finalizar compra" não gera pedido duplicado', story(
    'O cliente clica duas vezes seguidas, rapidamente, no botão "Finalizar compra".',
    'Apenas UM pedido é criado e cobrado.',
  ), async ({ app, page }) => {
    await page.getByTestId('add-p3').click();
    await expect(page.getByTestId('cart-count')).toHaveText('1');

    await page.getByTestId('checkout-btn').dblclick();
    await app.waitForEvent('OrderConfirmed');

    expect(await app.eventsOf('OrderCreated')).toHaveLength(1);
    await expect(page.getByTestId('order')).toHaveCount(1);
  });
});
