const { test, expect, story } = require('./support/fixtures');

test.describe('Banco', () => {
  test.beforeEach(async ({ app }) => app.tab('bank'));

  test('Transferência válida debita e credita os valores corretos', story(
    'Alice (saldo R$ 1000) transfere R$ 200 para Bob (saldo R$ 500).',
    'Alice fica com R$ 800, Bob com R$ 700, e as etapas acontecem na ordem certa: pedido → débito → conclusão.',
  ), async ({ app, page }) => {
    await page.getByTestId('tx-amount').fill('200');
    await page.getByTestId('transfer-btn').click();

    const done = await app.waitForEvent('TransferCompleted');
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 800');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 700');

    const chain = (await app.events())
      .filter((e) => e.status === 'DELIVERED' && e.correlationId === done.correlationId)
      .map((e) => e.type);
    expect(chain.indexOf('TransferRequested')).toBeLessThan(chain.indexOf('BalanceDebited'));
    expect(chain.indexOf('BalanceDebited')).toBeLessThan(chain.indexOf('TransferCompleted'));
  });

  test('Transferência acima do saldo é recusada', story(
    'Alice (saldo R$ 1000) tenta transferir R$ 5000 para Bob.',
    'A transferência é marcada como FALHOU por "Saldo insuficiente" e nenhum saldo muda.',
  ), async ({ app, page }) => {
    await page.getByTestId('tx-amount').fill('5000');
    await page.getByTestId('transfer-btn').click();

    const failed = await app.waitForEvent('TransferFailed');
    expect(failed.payload.reason).toBe('Saldo insuficiente');
    await expect(page.getByTestId('transfer-status')).toHaveText('FAILED');
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 1000');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 500');
  });

  test('A mesma transferência enviada duas vezes só é cobrada uma vez', story(
    'Um outro sistema envia por engano o mesmo pedido de transferência de R$ 100 duas vezes.',
    'O dinheiro sai da conta de Alice apenas uma vez (R$ 900) e a segunda solicitação é ignorada.',
  ), async ({ app, page }) => {
    const payload = { transferId: 'tx-dup', from: 'alice', to: 'bob', amount: 100 };
    await app.publish('TransferRequested', payload, { correlationId: 'tx-dup' });
    await app.publish('TransferRequested', payload, { correlationId: 'tx-dup' });

    await app.waitForEvent('TransferCompleted', { correlationId: 'tx-dup' });
    await app.waitForEvent('TransferIgnored', { correlationId: 'tx-dup' });
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 900');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 600');
  });

  test('Mensagem reentregue pela infraestrutura é descartada', story(
    'A fila de mensagens entrega a mesma mensagem de transferência (R$ 50) duas vezes, situação comum em sistemas distribuídos.',
    'A cópia repetida é descartada automaticamente e Alice é debitada uma única vez (R$ 950).',
  ), async ({ app, page }) => {
    const payload = { transferId: 'tx-redeliver', from: 'alice', to: 'bob', amount: 50 };
    const evt = await app.publish('TransferRequested', payload);
    await app.publish('TransferRequested', payload, { eventId: evt.eventId, correlationId: evt.correlationId });

    await app.waitForEvent('TransferRequested', { status: 'DUPLICATE_IGNORED' });
    await app.waitForEvent('TransferCompleted');
    await expect(page.getByTestId('bal-alice')).toHaveText('R$ 950');
    expect(await app.eventsOf('TransferIgnored')).toHaveLength(0);
  });

  test('Crédito sem uma transferência correspondente é bloqueado', story(
    'Chega uma mensagem de crédito de R$ 999 para Bob sem que exista uma transferência que a originou (mensagem fora de ordem ou fraudulenta).',
    'A mensagem é rejeitada e o saldo de Bob continua R$ 500.',
  ), async ({ app, page }) => {
    await app.publish('BalanceDebited', { transferId: 'tx-ghost', to: 'bob', amount: 999 });

    const rejected = await app.waitForEvent('EventRejected');
    expect(rejected.payload.transferId).toBe('tx-ghost');
    await expect(page.getByTestId('bal-bob')).toHaveText('R$ 500');
  });
});
