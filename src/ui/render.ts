import type { Difficulty, OffenseTeam, StoredCounter, Team } from '../api/types';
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

export function renderCounter({ counter, updatedAt, updatedBy }: StoredCounter, { canEdit, portraitOf }: RenderOptions): string {
  const { defense } = counter;
  return `
    <li>
      <details class="card">
        <summary class="card__summary">
          ${avatar(defense, portraitOf)}
          <span class="card__heading">
            <span class="card__title">${escape(defense.leader)}</span>
            ${defense.faction ? `<span class="card__subtitle">${escape(defense.faction)}</span>` : ''}
          </span>
          <svg class="card__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </summary>
        <div class="card__body">
          ${members(defense)}
          ${counter.notes ? `<p class="card__notes">${escape(counter.notes)}</p>` : ''}
          <h3 class="card__section-title">Counters</h3>
          <ol class="offense-list">${counter.offense.map((team) => renderOffense(team, portraitOf)).join('')}</ol>
          ${avoid(counter.avoid)}
          ${canEdit ? editFooter(counter.id, updatedAt, updatedBy) : ''}
        </div>
      </details>
    </li>`;
}

function renderOffense(team: OffenseTeam, portraitOf: RenderOptions['portraitOf']): string {
  return `
    <li class="offense">
      <div class="offense__header">
        ${avatar(team, portraitOf, 'avatar--sm')}
        <span class="offense__leader">${escape(team.leader)}</span>
        ${team.untested ? '<span class="badge badge--untested">Por testar</span>' : ''}
        ${team.difficulty ? `<span class="badge badge--${team.difficulty}">${DIFFICULTY_LABEL[team.difficulty]}</span>` : ''}
      </div>
      ${team.condition ? `<p class="offense__meta">Quando: ${escape(team.condition)}</p>` : ''}
      ${members(team)}
      ${team.minGear ? `<p class="offense__meta">Gear mínimo: ${escape(team.minGear)}</p>` : ''}
      ${team.notes ? `<p class="offense__notes">${escape(team.notes)}</p>` : ''}
    </li>`;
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
