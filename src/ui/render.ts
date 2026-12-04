import type { AvoidHit, CounterUse } from '../api/search';
import type { Difficulty, OffenseTeam, StoredCounter, Team, Vote, VoteTally } from '../api/types';
import { NO_VOTES } from '../api/votes';
import { escape } from './html';

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
};

const EDITED_AT = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'medium', timeStyle: 'short' });

export interface RenderOptions {
  /** Adds the last-edit line and an "Editar" button (officers only). */
  canEdit: boolean;
  /** Portrait URL for a leader name, if it is a known unit. */
  portraitOf(name: string): string | undefined;
}

export function renderCounter({ counter, updatedAt, updatedBy, votes }: StoredCounter, { canEdit, portraitOf }: RenderOptions): string {
  const { defense } = counter;
  return `
    <li>
      <details class="card">
        <summary class="card__summary">
          ${avatar(defense, portraitOf)}
          <span class="card__heading">
            <span class="card__title">${escape(defense.leader)}</span>
            ${defense.factions?.length ? `<span class="card__subtitle">${defense.factions.map(escape).join(' · ')}</span>` : ''}
          </span>
          <svg class="card__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div class="card__body">
          ${members(defense)}
          ${counter.notes ? `<p class="card__notes">${label('Dicas')}${escape(counter.notes)}</p>` : ''}
          <h3 class="card__section-title">Counters</h3>
          <ol class="offense-list">${counter.offense
            .map((team) => renderOffense(team, portraitOf, renderVotes(counter.id, team.id, votes[team.id])))
            .join('')}</ol>
          ${avoid(counter.avoid)}
          ${canEdit ? editFooter(counter.id, updatedAt, updatedBy) : ''}
        </div>
      </details>
    </li>`;
}

/**
 * "Melhor uso de equipa": the enemy team ("Contra: …") with the counter that uses the searched team.
 * "Ver equipa" switches back to the Counters tab with that enemy team searched.
 */
export function renderUse({ entry, team }: CounterUse, portraitOf: RenderOptions['portraitOf']): string {
  const { counter, votes } = entry;
  return `
    <li class="use">
      ${useEnemy(counter.defense, counter.id, portraitOf)}
      ${counter.notes ? `<p class="card__notes">${label('Dicas')}${escape(counter.notes)}</p>` : ''}
      <ol class="offense-list">${renderOffense(team, portraitOf, renderVotes(counter.id, team.id, votes[team.id]))}</ol>
    </li>`;
}

/** An enemy team whose "Não usar" list mentions the searched team. */
export function renderAvoidHit({ entry, text }: AvoidHit, portraitOf: RenderOptions['portraitOf']): string {
  return `
    <li class="use use--avoid">
      ${useEnemy(entry.counter.defense, entry.counter.id, portraitOf)}
      <p class="use__avoid">${label('Não usar')}${escape(text)}</p>
    </li>`;
}

function useEnemy(defense: StoredCounter['counter']['defense'], id: string, portraitOf: RenderOptions['portraitOf']): string {
  return `
    <div class="use__enemy">
      ${avatar(defense, portraitOf)}
      <span class="card__heading">
        <span class="use__against">Contra</span>
        <span class="card__title">${escape(defense.leader)}</span>
        ${defense.factions?.length ? `<span class="card__subtitle">${defense.factions.map(escape).join(' · ')}</span>` : ''}
      </span>
      <button type="button" class="link-button use__open" data-open-counter="${escape(id)}">Ver equipa</button>
    </div>`;
}

function renderOffense(team: OffenseTeam, portraitOf: RenderOptions['portraitOf'], votes: string): string {
  return `
    <li class="offense">
      <div class="offense__header">
        ${avatar(team, portraitOf, 'avatar--sm')}
        <span class="offense__leader">${escape(team.leader)}</span>
        ${team.untested ? '<span class="badge badge--untested">Por testar</span>' : ''}
        ${team.difficulty ? `<span class="badge badge--${team.difficulty}">${DIFFICULTY_LABEL[team.difficulty]}</span>` : ''}
      </div>
      ${members(team)}
      ${team.condition ? `<p class="offense__meta">${label('Quando')}${escape(team.condition)}</p>` : ''}
      ${team.minGear ? `<p class="offense__meta">${label('Gear mínimo')}${escape(team.minGear)}</p>` : ''}
      ${team.notes ? `<p class="offense__notes">${label('Dicas')}${escape(team.notes)}</p>` : ''}
      ${votes}
    </li>`;
}

/** 🏆 "Funcionou" / 🤔 "Talvez funcione" / 🪦 "Não funcionou" buttons with counts; the viewer's vote is pressed. */
const VOTE_CLASS: Record<Vote, string> = { 1: 'up', 0: 'maybe', [-1]: 'down' };

export function renderVotes(counterId: string, offenseId: string, tally: VoteTally = NO_VOTES): string {
  const button = (vote: Vote, icon: string, label: string, count: number) => `
    <button type="button" class="vote__btn vote__btn--${VOTE_CLASS[vote]}" data-vote="${vote}"
      aria-pressed="${tally.mine === vote}" title="${label}"
      aria-label="${label}: ${count} ${count === 1 ? 'voto' : 'votos'}">
      <span class="vote__icon" aria-hidden="true">${icon}</span>
      <span class="vote__count" aria-hidden="true">${count}</span>
    </button>`;
  return `
    <div class="vote" data-counter="${escape(counterId)}" data-offense="${escape(offenseId)}">
      ${button(1, '🏆', 'Funcionou', tally.up)}
      ${button(0, '🤔', 'Talvez funcione', tally.maybe)}
      ${button(-1, '🪦', 'Não funcionou', tally.down)}
    </div>`;
}

/** A bold "Label: " before a value. */
function label(text: string): string {
  return `<strong class="field-label">${text}:</strong> `;
}

function editFooter(id: string, updatedAt: string, updatedBy: string | null): string {
  const when = EDITED_AT.format(new Date(updatedAt));
  return `
    <div class="card__footer">
      <p class="card__edited">${updatedBy ? `Editado por ${escape(updatedBy)} em ${when}` : `Importado em ${when}`}</p>
      <button type="button" class="link-button" data-edit="${escape(id)}">Editar</button>
    </div>`;
}

function avoid(teams: string[] = []): string {
  if (!teams.length) return '';
  return `
    <h3 class="card__section-title card__section-title--avoid">Não usar</h3>
    <ul class="avoid-list">${teams.map((team) => `<li>${escape(team)}</li>`).join('')}</ul>`;
}

function members(team: Team): string {
  return team.members?.length
    ? `<p class="members">${team.members.map(escape).join(' · ')}</p>`
    : '';
}

function avatar(team: Team, portraitOf: RenderOptions['portraitOf'], modifier = ''): string {
  const src = portraitOf(team.leader);
  if (src) {
    return `<img class="avatar ${modifier}" src="${escape(src)}" alt="" loading="lazy" width="56" height="56" />`;
  }
  const initials = team.leader
    .split(/\s+/)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return `<span class="avatar avatar--initials ${modifier}" aria-hidden="true">${escape(initials)}</span>`;
}
