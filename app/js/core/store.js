// "Banco de dados" mock: todo o estado vive no localStorage.
// Cada escrita dispara 'state-changed' para a UI reagir (evento de front-end).
const STATE_KEY = 'eda.state';
const LOG_KEY = 'eda.events';

const seed = () => ({
  // E-commerce
  products: [
    { id: 'p1', name: 'Camiseta', price: 50, stock: 10 },
    { id: 'p2', name: 'Caneca', price: 30, stock: 0 },
    { id: 'p3', name: 'Boné', price: 40, stock: 3 },
  ],
  cart: [],
  orders: {},
  emails: [],
  // Banco
  accounts: { alice: 1000, bob: 500 },
  transfers: {},
  // Fórum (usuário logado = Ana)
  currentUser: 'Ana',
  posts: [{ id: 't1', title: 'Bem-vindo ao fórum!', author: 'Ana', replies: [], likes: 0, liked: false }],
  notifications: 0,
  typing: null,
});

const Store = {
  get() {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      const s = seed();
      localStorage.setItem(STATE_KEY, JSON.stringify(s));
      return s;
    }
    return JSON.parse(raw);
  },
  update(mutator) {
    const s = this.get();
    mutator(s);
    localStorage.setItem(STATE_KEY, JSON.stringify(s));
    window.dispatchEvent(new CustomEvent('state-changed'));
  },
  events() {
    return JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  },
  log(entry) {
    const list = this.events();
    list.push(entry);
    localStorage.setItem(LOG_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('state-changed'));
  },
  reset() {
    localStorage.removeItem(STATE_KEY);
    localStorage.removeItem(LOG_KEY);
    this.get();
  },
};
