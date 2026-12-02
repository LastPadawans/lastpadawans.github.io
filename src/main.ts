import './styles/main.scss';
import { authApi, type AccessDeniedReason, type SessionState } from './api/auth-api';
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
const loginError = $('#login-error');
const loginButton = $<HTMLButtonElement>('#login-button');
const switchAccount = $<HTMLButtonElement>('#switch-account');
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

const DENIED_MESSAGE: Record<AccessDeniedReason, string> = {
  not_in_server: 'Esta conta do Discord não está no servidor da guilda.',
  no_role: 'Esta conta do Discord não tem o role Padawans, Officer ou Lider no servidor da guilda.',
  no_discord: 'Não foi possível identificar a tua conta do Discord. Tenta entrar outra vez.',
};

function showLogin(message = '', canSwitchAccount = false): void {
  appView.hidden = true;
  session.hidden = true;
  results.innerHTML = '';
  footer.textContent = '';
  loginError.textContent = message;
  switchAccount.hidden = !canSwitchAccount;
  loginButton.hidden = canSwitchAccount;
  loginView.hidden = false;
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

function show(state: SessionState): void {
  if (state.status === 'member') showApp(state.member);
  else if (state.status === 'denied') showLogin(DENIED_MESSAGE[state.reason], true);
  else showLogin();
}

const CONNECTION_ERROR = 'Não foi possível entrar. Verifica a ligação e tenta novamente.';

loginButton.addEventListener('click', async () => {
  loginButton.disabled = true;
  loginError.textContent = '';
  try {
    await authApi.signIn(); // navigates away to Discord
  } catch {
    loginError.textContent = CONNECTION_ERROR;
    loginButton.disabled = false;
  }
});

async function signOut(): Promise<void> {
  try {
    await authApi.signOut();
    showLogin();
  } catch {
    loginError.textContent = 'Não foi possível sair. Tenta novamente.';
  }
}

$('#logout').addEventListener('click', signOut);
switchAccount.addEventListener('click', signOut);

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
  .then(show)
  .catch(() => showLogin(CONNECTION_ERROR));
