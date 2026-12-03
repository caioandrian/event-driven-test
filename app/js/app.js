// Cola da UI: abas, render reativo, delegação de eventos e hooks de teste.
const $ = (id) => document.getElementById(id);
const renderCache = {};

// Só re-renderiza um bloco se os dados mudaram (preserva foco/valor de inputs).
function section(key, data, el, template) {
  const json = JSON.stringify(data);
  if (renderCache[key] === json) return;
  renderCache[key] = json;
  el.innerHTML = template(data);
}

function renderLog() {
  const events = Store.events();
  section('log', events.slice(-40).reverse(), $('event-log'), (list) =>
    list.map((e) => `
      <tr data-testid="log-row" class="st-${e.status}">
        <td>${new Date(e.ts).toLocaleTimeString()}</td><td>${e.type}</td>
        <td>${e.status}</td><td><code>${e.correlationId}</code></td>
      </tr>`).join(''));
}

function render() {
  const s = Store.get();
  Shop.render(s);
  Bank.render(s);
  Forum.render(s);
  renderLog();
  $('offline-banner').hidden = !Bus.offline;
}

function showTab(name) {
  document.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== name));
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  const isReport = name === 'playwright';
  document.querySelector('aside').hidden = isReport; // relatório não exibe o log de eventos
  document.body.classList.toggle('no-log', isReport);
  if (isReport) Report.load();
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action],[data-tab]');
  if (!el) return;
  if (el.dataset.tab) return (location.hash = el.dataset.tab);
  const id = el.dataset.id;
  switch (el.dataset.action) {
    case 'add': return Shop.addToCart(id);
    case 'checkout': return Shop.checkout();
    case 'transfer':
      return Bank.transfer($('tx-from').value, $('tx-to').value, Number($('tx-amount').value));
    case 'new-post': {
      Forum.createPost($('post-title').value);
      $('post-title').value = '';
      return;
    }
    case 'reply': {
      const input = document.querySelector(`.reply-input[data-id="${id}"]`);
      Forum.reply(id, input.value);
      input.value = '';
      return;
    }
    case 'like': return Forum.toggleLike(id);
    case 'read-notifications': return Store.update((s) => (s.notifications = 0));
    case 'reload-report': return Report.load();
    case 'reset': return window.__resetApp();
  }
});

document.addEventListener('input', (ev) => {
  if (ev.target.classList.contains('reply-input')) Forum.typing();
});

window.addEventListener('state-changed', render);
window.addEventListener('storage', render); // sincronização entre abas do navegador
window.addEventListener('hashchange', () => showTab(location.hash.slice(1) || 'shop'));

// ---- Hooks de teste (usados pelo Playwright) ----
window.__bus = Bus;
window.__events = () => Store.events();
window.__state = () => Store.get();
window.__resetApp = () => {
  Bus.reset();
  Store.reset();
  Object.keys(renderCache).forEach((k) => delete renderCache[k]);
  render();
};

showTab(location.hash.slice(1) || 'shop');
render();
