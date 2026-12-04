import './styles/main.scss';
import { authApi, type AccessDeniedReason, type SessionState } from './api/auth-api';
import { countersApi } from './api/counters-api';
import { normalize } from './api/text';
import type { CounterQuery, Member, StoredCounter, Vote } from './api/types';
import { openEditor } from './ui/editor';
import { renderLoading } from './ui/loading';
import { renderAvoidHit, renderCounter, renderUse, renderVotes } from './ui/render';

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
const tabs = document.querySelectorAll<HTMLButtonElement>('[role="tab"]');
const usesSearch = $<HTMLInputElement>('#uses-search');
const usesStatus = $('#uses-status');
const usesResults = $<HTMLUListElement>('#uses-results');

let activeFilter = 'all';
let latestRequest = 0;
let latestUsesRequest = 0;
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
  if (location.hash === TAB_HASH.uses) selectTab('uses');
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
async function castVote(button: HTMLButtonElement, statusLine: HTMLElement): Promise<void> {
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
    statusLine.textContent = 'Não foi possível registar o voto. Verifica a ligação e tenta novamente.';
  }
}
results.addEventListener('click', (event) => {
  const voteButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-vote]');
  if (voteButton) return void castVote(voteButton, status);
  const id = (event.target as HTMLElement).closest<HTMLElement>('[data-edit]')?.dataset.edit;
  if (id && listed.has(id)) edit(listed.get(id));
});

// ───────────── Tabs: Counters / Melhor uso de equipa ─────────────

type Tab = 'counters' | 'uses';
const TAB_HASH: Record<Tab, string> = { counters: '', uses: '#uso' };

/** Shows a tab (ARIA tabs pattern) and refreshes it, so votes cast in the other one show up. */
function selectTab(tab: Tab, focus = false): void {
  for (const button of tabs) {
    const selected = button.id === `tab-${tab}`;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    $(`#${button.getAttribute('aria-controls')}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
  history.replaceState(history.state, '', `${location.pathname}${location.search}${TAB_HASH[tab]}`);
  if (tab === 'uses') refreshUses();
  else if (countersLoaded) refresh();
}

const tabOf = (button: HTMLButtonElement) => button.id.replace('tab-', '') as Tab;
for (const button of tabs) {
  button.addEventListener('click', () => selectTab(tabOf(button)));
  button.addEventListener('keydown', (event) => {
    const list = [...tabs];
    const at = list.indexOf(button);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabOf(list[(next + list.length) % list.length]), true);
  });
}

// ───────────── Melhor uso de equipa ─────────────

async function refreshUses(): Promise<void> {
  const request = ++latestUsesRequest;
  if (!usesSearch.value.trim()) {
    usesResults.innerHTML = '';
    usesStatus.textContent = '';
    return;
  }
  try {
    const [{ uses, avoid }, portraitOf] = await Promise.all([countersApi.findUses(usesSearch.value), loadPortraits()]);
    if (request !== latestUsesRequest) return; // a newer search already ran
    usesResults.innerHTML =
      uses.map((use) => renderUse(use, portraitOf)).join('') +
      (avoid.length
        ? `<li><h3 class="card__section-title card__section-title--avoid">Não usar contra</h3></li>` +
          avoid.map((hit) => renderAvoidHit(hit, portraitOf)).join('')
        : '');
    usesStatus.textContent = !uses.length
      ? 'Esta equipa ainda não aparece como counter. Experimenta outro nome ou sigla.'
      : uses.length === 1
        ? 'Funciona contra 1 equipa inimiga'
        : `Funciona contra ${uses.length} equipas inimigas (as melhores primeiro)`;
  } catch {
    if (request !== latestUsesRequest) return;
    usesResults.innerHTML = '';
    usesStatus.textContent = 'Não foi possível carregar os counters. Verifica a ligação e tenta novamente.';
  }
}

usesSearch.addEventListener('input', refreshUses);

/** "Ver equipa": the enemy team's full card in the Counters tab. */
async function openCounter(id: string): Promise<void> {
  const [entry] = (await countersApi.searchCounters({})).filter((e) => e.counter.id === id);
  if (!entry) return;
  activeFilter = 'all';
  filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === 'all')));
  search.value = entry.counter.defense.leader;
  selectTab('counters');
  await refresh();
  results.querySelector('details')?.setAttribute('open', '');
  results.querySelector('summary')?.focus();
}

usesResults.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const voteButton = target.closest<HTMLButtonElement>('[data-vote]');
  if (voteButton) return void castVote(voteButton, usesStatus);
  const open = target.closest<HTMLElement>('[data-open-counter]')?.dataset.openCounter;
  if (open) openCounter(open);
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
