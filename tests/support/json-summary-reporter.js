// Reporter customizado: gera app/report/results.json, consumido pela aba "Playwright".
// Só grava quando a SUÍTE COMPLETA é executada, para um run parcial não sobrescrever o report.
const fs = require('fs');
const path = require('path');

const OUTPUT = path.join(__dirname, '..', '..', 'app', 'report', 'results.json');
const stripAnsi = (s = '') => s.replace(/\u001b\[[0-9;]*m/g, '');
const AREA = { shop: 'Loja', bank: 'Banco', forum: 'Fórum', resilience: 'Resiliência', 'report-tab': 'Relatório' };

function isFullRun(config) {
  const args = process.argv.slice(process.argv.indexOf('test') + 1);
  const fileFilters = args.filter((a, i) => !a.startsWith('-') && !/^(-g|--grep|--grep-invert|--project|--workers|-j|--reporter)$/.test(args[i - 1] || ''));
  const partialFlags = args.some((a) => /^(-g|--grep|--grep-invert|--last-failed|--only-changed|--repeat-each)/.test(a));
  return fileFilters.length === 0 && !partialFlags && config.projects.every((p) => p.repeatEach === 1);
}

// Traduz o erro técnico do Playwright em uma frase legível.
function obtainedFromError(error) {
  if (!error) return 'O teste foi interrompido sem detalhes de erro.';
  const msg = stripAnsi(error.message || String(error));
  const expected = msg.match(/Expected[^:\n]*:\s*(.+)/);
  const received = msg.match(/Received[^:\n]*:\s*(.+)/);
  if (expected && received) return `Esperava-se ${expected[1].trim()}, mas o sistema apresentou ${received[1].trim()}.`;
  if (/timeout/i.test(msg)) return 'O sistema não reagiu dentro do tempo limite (o evento ou a mudança na tela não aconteceu).';
  return msg.split('\n')[0];
}

class JsonSummaryReporter {
  onBegin(config) {
    this.config = config;
    this.startedAt = new Date();
    this.results = new Map();
  }

  onTestEnd(test, result) {
    this.results.set(test.id, { test, result }); // mantém o último resultado (retries)
  }

  onEnd(fullResult) {
    if (!isFullRun(this.config)) {
      console.log('\n[json-summary] Execução parcial — app/report/results.json NÃO foi atualizado (rode `npm test` sem filtros).');
      return;
    }
    const tests = [...this.results.values()].map(({ test, result }) => {
      const note = (type) => (test.annotations.find((a) => a.type === type) || {}).description || '—';
      const file = path.basename(test.location.file).replace('.spec.js', '');
      const status = test.outcome() === 'flaky' ? 'flaky' : result.status === 'passed' ? 'passed' : result.status === 'skipped' ? 'skipped' : 'failed';
      const passed = status === 'passed' || status === 'flaky';
      return {
        area: AREA[file] || file,
        file: path.relative(process.cwd(), test.location.file).replace(/\\/g, '/'),
        suite: test.parent.title,
        title: test.title,
        status,
        duration: result.duration,
        retries: result.retry,
        tested: note('testado'),
        expected: note('esperado'),
        obtained: passed
          ? `Comportamento conforme o esperado (${(result.duration / 1000).toFixed(1)}s).`
          : status === 'skipped' ? 'Teste não executado.' : obtainedFromError(result.error),
        technicalError: result.error ? stripAnsi(result.error.message || '').slice(0, 2000) : null,
      };
    });
    const count = (s) => tests.filter((t) => t.status === s).length;
    const report = {
      generatedAt: new Date().toISOString(),
      status: fullResult.status === 'passed' ? 'passed' : 'failed',
      duration: Date.now() - this.startedAt.getTime(),
      totals: { total: tests.length, passed: count('passed'), failed: count('failed'), skipped: count('skipped'), flaky: count('flaky') },
      tests,
    };
    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, JSON.stringify(report, null, 2));
    console.log(`\n[json-summary] Report atualizado: app/report/results.json (${report.totals.passed}/${report.totals.total} passaram)`);
  }
}

module.exports = JsonSummaryReporter;
