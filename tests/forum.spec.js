const { test, expect, story } = require('./support/fixtures');

test.describe('Fórum', () => {
  test.beforeEach(async ({ app }) => app.tab('forum'));

  test('Resposta de outra pessoa notifica o autor do tópico', story(
    'Bruno responde ao tópico criado por Ana (usuária logada).',
    'Ana recebe 1 notificação na hora (sino com "1") e a resposta aparece no tópico.',
  ), async ({ app, page }) => {
    await page.getByTestId('forum-author').selectOption('Bruno');
    await page.getByTestId('reply-input-t1').fill('Olá, Ana!');
    await page.getByTestId('reply-btn-t1').click();

    const notif = await app.waitForEvent('NotificationRaised');
    expect(notif.payload.to).toBe('Ana');
    await expect(page.getByTestId('notif-badge')).toHaveText('1');
    await expect(page.getByTestId('replies-t1')).toContainText('Olá, Ana!');
  });

  test('Responder o próprio tópico não gera notificação', story(
    'Ana responde ao seu próprio tópico.',
    'A resposta é publicada, mas Ana NÃO recebe notificação (sino continua "0").',
  ), async ({ app, page }) => {
    await page.getByTestId('forum-author').selectOption('Ana');
    await page.getByTestId('reply-input-t1').fill('Complementando...');
    await page.getByTestId('reply-btn-t1').click();

    await app.waitForEvent('NotificationSkipped');
    expect(await app.eventsOf('NotificationRaised')).toHaveLength(0);
    await expect(page.getByTestId('notif-badge')).toHaveText('0');
  });

  test('Cliques rápidos em "curtir" terminam com a contagem correta', story(
    'O usuário clica 3 vezes seguidas no botão de curtir (curtir, descurtir, curtir).',
    'O tópico termina curtido, com exatamente 1 curtida.',
  ), async ({ app, page }) => {
    const like = page.getByTestId('like-t1');
    await like.click();
    await like.click();
    await like.click();

    await app.waitForEvent('LikeToggled', { count: 3 });
    await expect(like).toHaveText('❤ 1');
    await expect(like).toHaveAttribute('aria-pressed', 'true');
  });

  test('Aviso "está digitando..." aparece e desaparece sozinho', story(
    'Carla começa a digitar uma resposta em outro computador.',
    'Aparece "Carla está digitando..." e o aviso some sozinho poucos segundos depois que ela para.',
  ), async ({ app, page }) => {
    await app.publish('UserTyping', { user: 'Carla' });

    await expect(page.getByTestId('typing')).toHaveText('Carla está digitando...');
    await expect(page.getByTestId('typing')).toBeHidden({ timeout: 5000 });
  });

  test('Novo tópico é publicado na lista', story(
    'O usuário cria um tópico chamado "Dúvida sobre Playwright".',
    'O novo tópico aparece na lista do fórum.',
  ), async ({ app, page }) => {
    await page.getByTestId('post-title').fill('Dúvida sobre Playwright');
    await page.getByTestId('new-post-btn').click();

    await app.waitForEvent('PostCreated');
    await expect(page.getByText('Dúvida sobre Playwright')).toBeVisible();
  });
});
