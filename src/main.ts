import './styles/main.scss';
import { authApi, type AccessDeniedReason, type SessionState } from './api/auth-api';
import { countersApi } from './api/counters-api';
import { normalize } from './api/text';
import type { CounterQuery, Member, StoredCounter, Vote } from './api/types';
import { openEditor } from './ui/editor';
import { renderLoading } from './ui/loading';
import { renderCounter, renderVotes } from './ui/render';

/** The "Galactic Legends" tab: enemy teams whose leader is a GL (factions come from the leader). */
const GL_FACTION = 'Galactic Legend';

/** Filter tabs, expressed as API queries. */
const FILTERS: Record<string, CounterQuery> = {
  all: {},
  gl: { type: 'squad', faction: GL_FACTION },
  other: { type: 'squad', excludeFaction: GL_FACTION },
  fleet: { type: 'fleet' },
};

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const loadingView = $('#loading');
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
const newCounterButton = $<HTMLButtonElement>('#new-counter');

let activeFilter = 'all';
let latestRequest = 0;
/** Whether counters have loaded once; until then the list shows a loading quote. */
let countersLoaded = false;
/** Leaders and officers see edit controls; the database enforces the same rule. */
let canEdit = false;
/** The entries currently listed, by id, so "Editar" can find the one clicked. */
let listed = new Map<string, StoredCounter>();
/** Portrait lookup by leader name, from the units table; loaded once, initials until then. */
let portraits: Promise<(name: string) => string | undefined> | undefined;

function loadPortraits(): Promise<(name: string) => string | undefined> {
  portraits ??= countersApi.getUnits().then(
    (units) => {
      const byName = new Map(units.map((unit) => [normalize(unit.name), unit.image]));
      return (name: string) => byName.get(normalize(name));
    },
    () => {
      portraits = undefined; // try again on the next refresh
      return () => undefined;
    },
  );
  return portraits;
}

// ───────────── Login ─────────────

const DENIED_MESSAGE: Record<AccessDeniedReason, string> = {
  not_in_server: 'Esta conta do Discord não está no servidor da guilda.',
  no_role: 'Esta conta do Discord não tem o role Padawans, Officer ou Lider no servidor da guilda.',
  no_discord: 'Não foi possível identificar a tua conta do Discord. Tenta entrar outra vez.',
};

function showLoading(): void {
  loadingView.innerHTML = renderLoading();
  loginView.hidden = true;
  appView.hidden = true;
  loadingView.hidden = false;
}

function showLogin(message = '', canSwitchAccount = false): void {
  canEdit = false;
  loadingView.hidden = true;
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
  loadingView.hidden = true;
  loginView.hidden = true;
  sessionName.textContent = member.name;
  session.hidden = false;
  canEdit = member.role === 'leader' || member.role === 'officer';
  newCounterButton.hidden = !canEdit;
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
  showLoading();
  try {
    await authApi.signIn(); // navigates away to Discord
  } catch {
    showLogin(CONNECTION_ERROR);
    loginButton.disabled = false;
  }
});

// Coming back from Discord with the browser's Back button restores this page as it was left
// (mid sign-in, showing the loading quote): put the login screen back.
window.addEventListener('pageshow', (event) => {
  if (event.persisted && loginButton.disabled) {
    loginButton.disabled = false;
    showLogin();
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
  if (!countersLoaded) {
    results.innerHTML = `<li>${renderLoading()}</li>`;
    status.textContent = '';
  }
  try {
    const [counters, portraitOf] = await Promise.all([
      countersApi.searchCounters({ ...FILTERS[activeFilter], text: search.value }),
      loadPortraits(),
    ]);
    if (request !== latestRequest) return; // a newer search already ran
    countersLoaded = true;
    listed = new Map(counters.map((entry) => [entry.counter.id, entry]));
    results.innerHTML = counters.map((entry) => renderCounter(entry, { canEdit, portraitOf })).join('');
    status.textContent =
      counters.length === 1 ? '1 equipa encontrada' : `${counters.length} equipas encontradas`;
  } catch {
    if (request !== latestRequest) return;
    results.innerHTML = '';
    status.textContent = 'Não foi possível carregar os counters. Verifica a ligação e tenta novamente.';
  }
}

search.addEventListener('input', refresh);

// ───────────── Editing (officers) ─────────────

async function edit(entry?: StoredCounter): Promise<void> {
  try {
    const [units, all] = await Promise.all([countersApi.getUnits(), countersApi.searchCounters({})]);
    openEditor({
      entry,
      units,
      existingIds: all.map((e) => e.counter.id),
      api: countersApi,
      onChange: () => {
        refresh();
        countersApi.getLastUpdated().then((date) => (footer.textContent = `Atualizado em ${date}`)).catch(() => {});
      },
    });
  } catch {
    status.textContent = 'Não foi possível abrir o editor. Verifica a ligação e tenta novamente.';
  }
}

newCounterButton.addEventListener('click', () => edit());

// ───────────── Feedback votes ─────────────

/** One vote per member per offense team: pressing your current vote again removes it. */
async function castVote(button: HTMLButtonElement): Promise<void> {
  const block = button.closest<HTMLElement>('.vote')!;
  const { counter, offense } = block.dataset as { counter: string; offense: string };
  const vote = Number(button.dataset.vote) as Vote;
  const next = button.getAttribute('aria-pressed') === 'true' ? null : vote;
  block.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    const tally = await countersApi.vote(counter, offense, next);
    block.outerHTML = renderVotes(counter, offense, tally);
  } catch {
    block.querySelectorAll('button').forEach((b) => (b.disabled = false));
    status.textContent = 'Não foi possível registar o voto. Verifica a ligação e tenta novamente.';
  }
}
results.addEventListener('click', (event) => {
  const voteButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-vote]');
  if (voteButton) return void castVote(voteButton);
  const id = (event.target as HTMLElement).closest<HTMLElement>('[data-edit]')?.dataset.edit;
  if (id && listed.has(id)) edit(listed.get(id));
});

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    activeFilter = button.dataset.filter!;
    filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    refresh();
  });
}

showLoading();
authApi
  .restoreSession()
  .then(show)
  .catch(() => showLogin(CONNECTION_ERROR));
