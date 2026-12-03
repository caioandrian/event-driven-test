const { test, expect, story } = require('./support/fixtures');

const fakeReport = {
  generatedAt: '2026-12-03T12:00:00.000Z',
  status: 'failed',
  duration: 4200,
  totals: { total: 2, passed: 1, failed: 1, skipped: 0, flaky: 0 },
  tests: [
    { area: 'Loja', file: 'tests/shop.spec.js', suite: 'Loja virtual', title: 'Caso que passou', status: 'passed', duration: 900, retries: 0, tested: 'Algo testado', expected: 'Algo esperado', obtained: 'Comportamento conforme o esperado (0.9s).', technicalError: null },
    { area: 'Banco', file: 'tests/bank.spec.js', suite: 'Banco', title: 'Caso que falhou', status: 'failed', duration: 5000, retries: 0, tested: 'Outra coisa', expected: 'Saldo R$ 800', obtained: 'Esperava-se "R$ 800", mas o sistema apresentou "R$ 1000".', technicalError: 'Error: expect(locator).toHaveText(expected)' },
  ],
};

test.describe('Relatório', () => {
  test('Aba "Playwright" exibe o resumo e os casos de teste', story(
    'O usuário abre a aba "Playwright" com um relatório de exemplo (1 caso aprovado e 1 reprovado).',
    'A aba mostra o resultado geral, os totais (1 passou, 1 falhou) e cada caso abre e fecha mostrando o que foi testado, o esperado e o obtido.',
  ), async ({ app, page }) => {
    await page.route('**/report/results.json', (route) => route.fulfill({ json: fakeReport }));
    await app.tab('playwright');

    await expect(page.getByText('Log de eventos (broker mock)')).toBeHidden();
    await expect(page.getByTestId('report-status')).toHaveText('FALHOU');
    await expect(page.getByTestId('report-passed')).toHaveText('1');
    await expect(page.getByTestId('report-failed')).toHaveText('1');

    const failedCase = page.getByTestId('report-case').filter({ hasText: 'Caso que falhou' });
    await expect(page.getByTestId('report-case')).toHaveCount(2);
    await expect(failedCase.getByTestId('case-expected')).toBeHidden(); // collapse fechado

    await failedCase.locator('> summary').click(); // abre o collapse
    await expect(failedCase.getByTestId('case-tested')).toHaveText('Outra coisa');
    await expect(failedCase.getByTestId('case-expected')).toHaveText('Saldo R$ 800');
    await expect(failedCase.getByTestId('case-obtained')).toContainText('o sistema apresentou "R$ 1000"');
  });
});
