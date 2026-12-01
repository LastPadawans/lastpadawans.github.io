import './styles/main.scss';
import { countersApi } from './api/counters-api';
import type { CounterQuery } from './api/types';
import { renderCounter } from './ui/render';

const GL_TAG = 'galactic-legend';

/** Filter tabs, expressed as API queries. */
const FILTERS: Record<string, CounterQuery> = {
  all: {},
  gl: { type: 'squad', tags: [GL_TAG] },
  other: { type: 'squad', excludeTags: [GL_TAG] },
  fleet: { type: 'fleet' },
};

const search = document.querySelector<HTMLInputElement>('#search')!;
const filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-filter]');
const status = document.querySelector<HTMLElement>('#status')!;
const results = document.querySelector<HTMLUListElement>('#results')!;
const footer = document.querySelector<HTMLElement>('#footer')!;

let activeFilter = 'all';
let latestRequest = 0;

async function refresh(): Promise<void> {
  const request = ++latestRequest;
  try {
    const counters = await countersApi.searchCounters({ ...FILTERS[activeFilter], text: search.value });
    if (request !== latestRequest) return; // a newer search already ran
    results.innerHTML = counters.map(renderCounter).join('');
    status.textContent =
      counters.length === 1 ? '1 equipa encontrada' : `${counters.length} equipas encontradas`;
  } catch {
    if (request !== latestRequest) return;
    results.innerHTML = '';
    status.textContent = 'Não foi possível carregar os counters. Verifica a ligação e tenta novamente.';
  }
}

search.addEventListener('input', refresh);

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter!;
    filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    refresh();
  });
}

refresh();
countersApi
  .getLastUpdated()
  .then((date) => (footer.textContent = `Atualizado em ${date}`))
  .catch(() => {});
