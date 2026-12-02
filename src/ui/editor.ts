// Officer editor: a modal form to create, edit or delete a counter.
import { CounterWriteError, type CounterWriteFailure, type CountersApi } from '../api/counters-api';
import type { CounterType, StoredCounter, Unit } from '../api/types';
import {
  buildCounter,
  emptyInput,
  emptyOffense,
  toInput,
  type CounterInput,
  type OffenseInput,
} from './counter-form';
import { escape } from './html';

export interface EditorOptions {
  /** The counter to edit; absent to create a new enemy team. */
  entry?: StoredCounter;
  units: Unit[];
  existingIds: string[];
  api: Pick<CountersApi, 'saveCounter' | 'deleteCounter'>;
  /** Called after a successful save or delete, to refresh the list. */
  onChange(): void;
}

const FAILURE_MESSAGE: Record<CounterWriteFailure, string> = {
  conflict:
    'Outro oficial alterou ou apagou esta equipa entretanto. Fecha o editor para veres a versão atual e volta a aplicar as tuas alterações.',
  exists: 'Já existe uma equipa com este id. Edita essa equipa, ou muda o líder.',
  invalid: 'A base de dados recusou os dados. Verifica os campos e tenta outra vez.',
  forbidden: 'Não tens permissão para editar: é preciso o role Officer ou Lider. Se o teu role mudou, sai e volta a entrar.',
};

const LIST_ID: Record<CounterType, string> = { squad: 'units-character', fleet: 'units-ship' };

let dialog: HTMLDialogElement | undefined;

export function openEditor({ entry, units, existingIds, api, onChange }: EditorOptions): void {
  dialog ??= document.body.appendChild(Object.assign(document.createElement('dialog'), { className: 'editor' }));
  const editor = dialog;
  const original = entry?.counter;

  editor.innerHTML = `
    ${datalists(units)}
    <form class="editor__form" novalidate>
      <header class="editor__header">
        <h2 class="editor__title">${original ? `Editar ${escape(original.defense.leader)}` : 'Nova equipa inimiga'}</h2>
        <button type="button" class="link-button" data-action="close">Fechar</button>
      </header>
      <div class="editor__body">${fields(original ? toInput(original) : emptyInput())}</div>
      <footer class="editor__footer">
        <p class="editor__error" role="alert"></p>
        <div class="editor__buttons">
          ${original ? '<button type="button" class="button button--danger" data-action="delete">Apagar equipa</button>' : ''}
          <button type="submit" class="button">Guardar</button>
        </div>
      </footer>
    </form>`;

  const form = editor.querySelector('form')!;
  const error = editor.querySelector<HTMLElement>('.editor__error')!;
  let dirty = false;

  const busy = (on: boolean) => form.querySelectorAll('button').forEach((b) => (b.disabled = on));
  const fail = (e: unknown) => {
    error.textContent =
      e instanceof CounterWriteError
        ? FAILURE_MESSAGE[e.reason]
        : 'Não foi possível guardar. Verifica a ligação e tenta novamente.';
  };
  const close = () => {
    if (!dirty || confirm('Descartar as alterações?')) editor.close();
  };

  form.addEventListener('input', () => (dirty = true));
  form.addEventListener('change', (event) => {
    if ((event.target as HTMLElement).matches('[name="type"]')) updateLeaderLists(form);
  });

  form.addEventListener('click', async (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
    if (!button) return;
    const action = button.dataset.action!;
    if (action === 'close') return close();
    if (action === 'delete') {
      if (!confirm(`Apagar «${original!.defense.leader}»? A versão atual fica guardada no histórico.`)) return;
      busy(true);
      try {
        await api.deleteCounter(original!.id, entry!.updatedAt);
        editor.close();
        onChange();
      } catch (e) {
        fail(e);
      } finally {
        busy(false);
      }
      return;
    }

    // Counter list actions: rebuild the list from what is typed, then re-render it.
    const input = readInput(form);
    const index = Number(button.closest<HTMLElement>('[data-index]')?.dataset.index);
    if (action === 'add') input.offense.push(emptyOffense());
    if (action === 'remove') input.offense.splice(index, 1);
    if (action === 'up' && index > 0) input.offense.splice(index - 1, 0, ...input.offense.splice(index, 1));
    if (action === 'down') input.offense.splice(index + 1, 0, ...input.offense.splice(index, 1));
    form.querySelector('.editor__offense')!.outerHTML = offenseList(input.offense, input.type);
    dirty = true;
    if (action === 'add') form.querySelector<HTMLInputElement>('.editor__offense-item:last-child [name="o-leader"]')?.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = buildCounter(readInput(form), { original, units, existingIds });
    if ('error' in result) {
      error.textContent = result.error;
      return;
    }
    busy(true);
    error.textContent = '';
    try {
      await api.saveCounter(result.counter, entry?.updatedAt ?? null);
      editor.close();
      onChange();
    } catch (e) {
      fail(e);
    } finally {
      busy(false);
    }
  });

  // Esc: ask before throwing away edits.
  editor.oncancel = (event) => {
    event.preventDefault();
    close();
  };

  editor.showModal();
  if (!original) form.querySelector<HTMLInputElement>('[name="leader"]')?.focus();
}

// ───────────── Markup ─────────────

function fields(input: CounterInput): string {
  return `
    <fieldset class="editor__section">
      <legend class="editor__legend">Equipa inimiga (defesa)</legend>
      <label class="field">
        <span class="field__label">Tipo</span>
        <select class="input" name="type">
          <option value="squad"${input.type === 'squad' ? ' selected' : ''}>Esquadrão</option>
          <option value="fleet"${input.type === 'fleet' ? ' selected' : ''}>Frota</option>
        </select>
      </label>
      ${text('leader', 'Líder', input.leader, { list: LIST_ID[input.type], required: true })}
      ${text('faction', 'Fação ou subtítulo', input.faction, { placeholder: 'ex.: Galactic Legend' })}
      ${area('members', 'Membros (um por linha)', input.members, 3)}
      ${text('tags', 'Siglas e tags de pesquisa (separadas por vírgulas)', input.tags, { placeholder: 'ex.: slkr, first-order' })}
      ${check('galacticLegend', 'Galactic Legend (aparece no filtro GLs)', input.galacticLegend)}
    </fieldset>

    ${area('notes', 'Dicas para atacar (ordem de abate, datacrons…)', input.notes, 3)}

    <fieldset class="editor__section">
      <legend class="editor__legend">Counters</legend>
      ${offenseList(input.offense, input.type)}
      <button type="button" class="button button--secondary" data-action="add">+ Adicionar counter</button>
    </fieldset>

    ${area('avoid', 'Não usar (um por linha, com o motivo)', input.avoid, 3)}`;
}

function offenseList(teams: OffenseInput[], type: CounterType): string {
  return `<ol class="editor__offense">${teams.map((team, i) => offenseItem(team, i, teams.length, type)).join('')}</ol>`;
}

function offenseItem(team: OffenseInput, index: number, count: number, type: CounterType): string {
  const difficulty = (value: string, label: string) =>
    `<option value="${value}"${team.difficulty === value ? ' selected' : ''}>${label}</option>`;
  return `
    <li class="editor__offense-item" data-index="${index}">
      <div class="editor__offense-header">
        <span class="editor__offense-title">Counter ${index + 1}</span>
        <button type="button" class="icon-button" data-action="up" aria-label="Subir counter ${index + 1}"${index === 0 ? ' disabled' : ''}>↑</button>
        <button type="button" class="icon-button" data-action="down" aria-label="Descer counter ${index + 1}"${index === count - 1 ? ' disabled' : ''}>↓</button>
        <button type="button" class="icon-button icon-button--danger" data-action="remove" aria-label="Remover counter ${index + 1}">✕</button>
      </div>
      ${text('o-leader', 'Líder', team.leader, { list: LIST_ID[type], required: true })}
      ${area('o-members', 'Membros (um por linha)', team.members, 2)}
      ${text('o-condition', 'Quando (variante da defesa)', team.condition, { placeholder: 'ex.: sem CAT' })}
      <div class="editor__grid">
        <label class="field">
          <span class="field__label">Dificuldade</span>
          <select class="input" name="o-difficulty">
            ${difficulty('', '—')}${difficulty('easy', 'Fácil')}${difficulty('medium', 'Média')}${difficulty('hard', 'Difícil')}
          </select>
        </label>
        ${text('o-minGear', 'Gear mínimo', team.minGear, { placeholder: 'ex.: R7' })}
      </div>
      ${check('o-untested', 'Por testar', team.untested)}
      ${area('o-notes', 'Notas (escreve os omicrons por extenso: "Hera com omicron")', team.notes, 2)}
    </li>`;
}

function text(name: string, label: string, value: string, opts: { list?: string; placeholder?: string; required?: boolean } = {}): string {
  return `
    <label class="field">
      <span class="field__label">${label}</span>
      <input class="input" name="${name}" value="${escape(value)}" autocomplete="off"
        ${opts.list ? `list="${opts.list}"` : ''} ${opts.placeholder ? `placeholder="${escape(opts.placeholder)}"` : ''}
        ${opts.required ? 'required' : ''} />
    </label>`;
}

function area(name: string, label: string, value: string, rows: number): string {
  return `
    <label class="field">
      <span class="field__label">${label}</span>
      <textarea class="input input--area" name="${name}" rows="${rows}">${escape(value)}</textarea>
    </label>`;
}

function check(name: string, label: string, checked: boolean): string {
  return `
    <label class="check">
      <input type="checkbox" name="${name}"${checked ? ' checked' : ''} />
      <span>${label}</span>
    </label>`;
}

function datalists(units: Unit[]): string {
  const list = (kind: Unit['kind']) =>
    `<datalist id="${LIST_ID[kind === 'ship' ? 'fleet' : 'squad']}">${units
      .filter((u) => u.kind === kind)
      .map((u) => `<option value="${escape(u.name)}"></option>`)
      .join('')}</datalist>`;
  return list('character') + list('ship');
}

// ───────────── Reading the form ─────────────

function readInput(form: HTMLFormElement): CounterInput {
  const value = (root: ParentNode, name: string) =>
    root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${name}"]`)!.value;
  const checked = (root: ParentNode, name: string) => root.querySelector<HTMLInputElement>(`[name="${name}"]`)!.checked;
  return {
    type: value(form, 'type') as CounterType,
    leader: value(form, 'leader'),
    faction: value(form, 'faction'),
    members: value(form, 'members'),
    tags: value(form, 'tags'),
    galacticLegend: checked(form, 'galacticLegend'),
    notes: value(form, 'notes'),
    offense: [...form.querySelectorAll<HTMLElement>('.editor__offense-item')].map((item) => ({
      leader: value(item, 'o-leader'),
      members: value(item, 'o-members'),
      condition: value(item, 'o-condition'),
      difficulty: value(item, 'o-difficulty') as OffenseInput['difficulty'],
      untested: checked(item, 'o-untested'),
      minGear: value(item, 'o-minGear'),
      notes: value(item, 'o-notes'),
    })),
    avoid: value(form, 'avoid'),
  };
}

/** Squads pick leaders from characters, fleets from ships. */
function updateLeaderLists(form: HTMLFormElement): void {
  const list = LIST_ID[(form.querySelector<HTMLSelectElement>('[name="type"]')!.value as CounterType)];
  form.querySelectorAll('[name="leader"], [name="o-leader"]').forEach((input) => input.setAttribute('list', list));
}
