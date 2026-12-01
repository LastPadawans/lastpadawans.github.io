import type { Counter, Difficulty, OffenseTeam, Team } from '../api/types';

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
};

export function renderCounter(counter: Counter): string {
  const { defense } = counter;
  return `
    <li>
      <details class="card">
        <summary class="card__summary">
          ${avatar(defense)}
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
          <ol class="offense-list">${counter.offense.map(renderOffense).join('')}</ol>
          ${avoid(counter.avoid)}
        </div>
      </details>
    </li>`;
}

function renderOffense(team: OffenseTeam): string {
  return `
    <li class="offense">
      <div class="offense__header">
        ${avatar(team, 'avatar--sm')}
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

function avatar(team: Team, modifier = ''): string {
  if (team.image) {
    const src = team.image.startsWith('https://') ? team.image : `${import.meta.env.BASE_URL}${team.image}`;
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

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
