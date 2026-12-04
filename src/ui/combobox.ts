// Unit-name combobox (ARIA 1.2 combobox + listbox). Typing filters the list; the ▾ button always
// shows every unit with the current one highlighted (a native <datalist> only shows matches).
// Handlers are delegated from the editor form, so fields re-rendered later work too.
import { normalize } from '../api/text.ts';
import type { Unit } from '../api/types';
import { escape } from './html.ts';

export type UnitKind = Unit['kind'];

let nextId = 0;

/** Markup for a leader field backed by the unit list of `kind`. */
export function comboboxField(name: string, label: string, value: string, kind: UnitKind): string {
  const id = `combo-${++nextId}`;
  return `
    <div class="field">
      <label class="field__label" for="${id}">${label}</label>
      <div class="combo" data-kind="${kind}">
        <input id="${id}" class="input combo__input" name="${name}" value="${escape(value)}" autocomplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" required />
        <button type="button" class="combo__toggle" tabindex="-1" aria-label="Mostrar todos os nomes"
          aria-controls="${id}-list" aria-expanded="false">▾</button>
        <ul class="combo__list" id="${id}-list" role="listbox" aria-label="${label}" hidden></ul>
      </div>
    </div>`;
}

/**
 * Switches every unit-backed field under `root` (leader comboboxes, member pickers) to another unit
 * kind: squads use characters, fleets ships.
 */
export function setComboboxKind(root: ParentNode, kind: UnitKind): void {
  root.querySelectorAll<HTMLElement>('.combo, .multi').forEach((field) => (field.dataset.kind = kind));
}

/**
 * Wires all comboboxes inside `root` (now and later). Choosing a unit sets the input's value and
 * fires a bubbling `change` event.
 */
export function bindComboboxes(root: HTMLElement, units: Unit[]): void {
  let open: { combo: HTMLElement; items: Unit[]; active: number } | undefined;

  const parts = (combo: HTMLElement) => ({
    input: combo.querySelector<HTMLInputElement>('.combo__input')!,
    toggle: combo.querySelector<HTMLButtonElement>('.combo__toggle')!,
    list: combo.querySelector<HTMLUListElement>('.combo__list')!,
  });

  function show(combo: HTMLElement, query: string): void {
    if (open && open.combo !== combo) close();
    const { input, toggle, list } = parts(combo);
    const items = filter(units, combo.dataset.kind as UnitKind, query);
    const current = normalize(input.value.trim());
    const selected = items.findIndex((unit) => normalize(unit.name) === current);

    list.innerHTML = items.length
      ? items
          .map(
            (unit, i) => `
              <li id="${list.id}-${i}" class="combo__option" role="option" data-index="${i}"
                aria-selected="${i === selected}">
                <img class="combo__portrait" src="${escape(unit.image)}" alt="" loading="lazy" width="28" height="28" />
                <span>${escape(unit.name)}</span>
              </li>`,
          )
          .join('')
      : '<li class="combo__empty" role="presentation">Nenhum nome encontrado (podes escrever na mesma)</li>';

    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-expanded', 'true');
    open = { combo, items, active: -1 };
    // With the full list, start on the current name; while typing, on the best match.
    activate(selected >= 0 ? selected : query.trim() && items.length ? 0 : -1);
  }

  function close(): void {
    if (!open) return;
    const { input, toggle, list } = parts(open.combo);
    list.hidden = true;
    list.innerHTML = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    toggle.setAttribute('aria-expanded', 'false');
    open = undefined;
  }

  function activate(index: number): void {
    if (!open) return;
    const { input, list } = parts(open.combo);
    list.querySelector('.combo__option--active')?.classList.remove('combo__option--active');
    open.active = index;
    const option = index >= 0 ? list.querySelector<HTMLElement>(`#${list.id}-${index}`) : null;
    if (!option) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    option.classList.add('combo__option--active');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  function choose(index: number): void {
    if (!open) return;
    const unit = open.items[index];
    const { input } = parts(open.combo);
    close();
    if (!unit) return;
    input.value = unit.name;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  root.addEventListener('input', (event) => {
    const input = event.target as HTMLElement;
    if (input.matches('.combo__input')) show(input.closest<HTMLElement>('.combo')!, (input as HTMLInputElement).value);
  });

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const toggle = target.closest<HTMLButtonElement>('.combo__toggle');
    if (toggle) {
      const combo = toggle.closest<HTMLElement>('.combo')!;
      if (open?.combo === combo) close();
      else show(combo, '');
      parts(combo).input.focus();
      return;
    }
    const option = target.closest<HTMLElement>('.combo__option');
    if (option) choose(Number(option.dataset.index));
  });

  // Keep focus in the input while clicking an option or the toggle.
  root.addEventListener('mousedown', (event) => {
    if ((event.target as HTMLElement).closest('.combo__option, .combo__toggle')) event.preventDefault();
  });

  root.addEventListener('keydown', (event) => {
    const input = event.target as HTMLInputElement;
    if (!input.matches('.combo__input')) return;
    const combo = input.closest<HTMLElement>('.combo')!;
    const isOpen = open?.combo === combo;
    const count = open?.items.length ?? 0;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen || event.altKey) show(combo, event.altKey ? '' : input.value);
      else activate(Math.min(open!.active + 1, count - 1));
    } else if (event.key === 'ArrowUp' && isOpen) {
      event.preventDefault();
      activate(Math.max(open!.active - 1, 0));
    } else if (event.key === 'Enter' && isOpen && open!.active >= 0) {
      event.preventDefault(); // pick the name instead of submitting the form
      choose(open!.active);
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault(); // close the list, not the editor dialog
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      close();
    }
  });

  root.addEventListener('focusout', (event) => {
    if (!open) return;
    const next = (event as FocusEvent).relatedTarget as Node | null;
    if (!next || !open.combo.contains(next)) close();
  });
}

/** Units of `kind` matching every word of `query`; names starting with it first. */
export function filter(units: Unit[], kind: UnitKind, query: string): Unit[] {
  const q = normalize(query.trim());
  const words = q.split(/\s+/).filter(Boolean);
  return units
    .filter((unit) => unit.kind === kind)
    .map((unit) => ({ unit, name: normalize(unit.name) }))
    .filter(({ name }) => words.every((word) => name.includes(word)))
    .sort((a, b) => Number(!a.name.startsWith(q)) - Number(!b.name.startsWith(q)) || a.unit.name.localeCompare(b.unit.name))
    .map(({ unit }) => unit);
}
