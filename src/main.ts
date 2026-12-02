import './styles/main.scss';
import { authApi } from './api/auth-api';
import { countersApi } from './api/counters-api';
import type { CounterQuery, Member } from './api/types';
import { renderCounter } from './ui/render';

const GL_TAG = 'galactic-legend';

/** Filter tabs, expressed as API queries. */
const FILTERS: Record<string, CounterQuery> = {
  all: {},
  gl: { type: 'squad', tags: [GL_TAG] },
  other: { type: 'squad', excludeTags: [GL_TAG] },
  fleet: { type: 'fleet' },
};

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const loginView = $('#login');
const loginForm = $<HTMLFormElement>('#login-form');
const loginName = $<HTMLInputElement>('#login-name');
const loginCode = $<HTMLInputElement>('#login-code');
const loginError = $('#login-error');
const loginButton = loginForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const session = $('#session');
const sessionName = $('#session-name');
const appView = $('#app');
const search = $<HTMLInputElement>('#search');
const filterButtons = document.querySelectorAll<HTMLButtonElement>('[data-filter]');
const status = $('#status');
const results = $<HTMLUListElement>('#results');
const footer = $('#footer');

let activeFilter = 'all';
let latestRequest = 0;

// ───────────── Login ─────────────

function showLogin(): void {
  appView.hidden = true;
  session.hidden = true;
  results.innerHTML = '';
  footer.textContent = '';
  loginView.hidden = false;
  loginName.focus();
}

function showApp(member: Member): void {
  loginView.hidden = true;
  sessionName.textContent = member.name;
  session.hidden = false;
  appView.hidden = false;
  refresh();
  countersApi
    .getLastUpdated()
    .then((date) => (footer.textContent = `Atualizado em ${date}`))
    .catch(() => {});
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!loginName.value.trim() || !loginCode.value.trim()) {
    loginError.textContent = 'Preenche o nome e o ally code.';
    return;
  }
  loginButton.disabled = true;
  loginError.textContent = '';
  try {
    const member = await authApi.login(loginName.value, loginCode.value);
    if (member) {
      loginForm.reset();
      showApp(member);
    } else {
      loginError.textContent = 'Nome ou ally code errados.';
      loginCode.select();
    }
  } catch {
    loginError.textContent = 'Não foi possível entrar. Verifica a ligação e tenta novamente.';
  } finally {
    loginButton.disabled = false;
  }
});

$('#logout').addEventListener('click', () => {
  authApi.logout();
  showLogin();
});

// ───────────── Counters ─────────────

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

authApi
  .restoreSession()
  .then((member) => (member ? showApp(member) : showLogin()))
  .catch(showLogin);
