// Team-member picker: chips for the chosen members, a search box that suggests units (with
// portraits) and also accepts free text ("Mara Jade (omicron)", "REFORÇO 1: …"), up to a maximum.
// ARIA combobox + listbox. Handlers are delegated from the editor form, so fields re-rendered
// later (the counter list) work too.
import { normalize } from '../api/text.ts';
import type { Unit } from '../api/types.ts';
import { filter } from './combobox.ts';
import { escape } from './html.ts';

export const MAX_MEMBERS = 4;

let nextId = 0;

/** Markup for a member picker named `name`, suggesting units of `kind`. */
export function multiselectField(name: string, label: string, values: string[], kind: Unit['kind']): string {
  const id = `multi-${++nextId}`;
  return `
    <div class="field">
      <label class="field__label" for="${id}">${label}</label>
      <div class="multi" data-name="${name}" data-kind="${kind}">
        <ul class="multi__chips" aria-label="${label}: escolhidos">${chips(values)}</ul>
        <input id="${id}" class="input multi__input" autocomplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" />
        <ul class="multi__list" id="${id}-list" role="listbox" aria-label="${label}" hidden></ul>
      </div>
    </div>`;
}

/** The chosen values of the picker named `name` inside `root` (e.g. one counter's item). */
export function readMultiselect(root: ParentNode, name: string): string[] {
  return [...root.querySelectorAll<HTMLElement>(`.multi[data-name="${name}"] .multi__chip`)].map((c) => c.dataset.value!);
}

/** Wires every picker under `root`. Each change fires a bubbling `change` on the `.multi`. */
export function bindMultiselects(root: HTMLElement, units: Unit[]): void {
  type Item = { value: string; unit?: Unit };
  let open: { multi: HTMLElement; items: Item[]; active: number } | undefined;

  const parts = (multi: HTMLElement) => ({
    input: multi.querySelector<HTMLInputElement>('.multi__input')!,
    list: multi.querySelector<HTMLUListElement>('.multi__list')!,
    chipList: multi.querySelector<HTMLUListElement>('.multi__chips')!,
  });
  const selected = (multi: HTMLElement) =>
    [...multi.querySelectorAll<HTMLElement>('.multi__chip')].map((c) => c.dataset.value!);

  /** Disables the search box once the maximum is reached. */
  function sync(multi: HTMLElement): void {
    const { input } = parts(multi);
    const full = selected(multi).length >= MAX_MEMBERS;
    input.disabled = full;
    input.placeholder = full ? `Máximo de ${MAX_MEMBERS}` : 'Procurar ou escrever…';
  }

  function show(multi: HTMLElement): void {
    if (open && open.multi !== multi) close();
    const { input, list } = parts(multi);
    if (input.disabled) return close();
    const text = input.value.trim();
    const taken = new Set(selected(multi).map(normalize));
    const matches: Item[] = filter(units, multi.dataset.kind as Unit['kind'], text)
      .filter((u) => !taken.has(normalize(u.name)))
      .map((unit) => ({ value: unit.name, unit }));
    const exact = matches.some((m) => normalize(m.value) === normalize(text));
    const items: Item[] = text && !exact && !taken.has(normalize(text)) ? [...matches, { value: text }] : matches;

    list.innerHTML = items.length
      ? items
          .map((item, i) =>
            item.unit
              ? `<li id="${list.id}-${i}" class="combo__option" role="option" aria-selected="false" data-index="${i}">
                  <img class="combo__portrait" src="${escape(item.unit.image)}" alt="" loading="lazy" width="28" height="28" />
                  <span>${escape(item.value)}</span>
                </li>`
              : `<li id="${list.id}-${i}" class="combo__option multi__free" role="option" aria-selected="false" data-index="${i}">
                  Adicionar «${escape(item.value)}» como texto
                </li>`,
          )
          .join('')
      : '<li class="combo__empty" role="presentation">Escreve para procurar ou adicionar texto</li>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    open = { multi, items, active: -1 };
    // While typing, start on the best unit match, or on "add as text" when nothing matches.
    activate(text && items.length ? 0 : -1);
  }

  function close(): void {
    if (!open) return;
    const { input, list } = parts(open.multi);
    list.hidden = true;
    list.innerHTML = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    open = undefined;
  }

  function activate(index: number): void {
    if (!open) return;
    const { input, list } = parts(open.multi);
    list.querySelector('.combo__option--active')?.classList.remove('combo__option--active');
    open.active = index;
    const option = index >= 0 ? list.querySelector<HTMLElement>(`#${list.id}-${index}`) : null;
    if (!option) return input.removeAttribute('aria-activedescendant');
    option.classList.add('combo__option--active');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  function update(multi: HTMLElement, values: string[]): void {
    parts(multi).chipList.innerHTML = chips(values);
    sync(multi);
    multi.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function add(index: number): void {
    if (!open?.items[index]) return;
    const { multi } = open;
    const { input } = parts(multi);
    update(multi, [...selected(multi), open.items[index].value]);
    input.value = '';
    if (input.disabled) close();
    else show(multi);
  }

  // Disable full pickers as soon as the editor renders them.
  root.querySelectorAll<HTMLElement>('.multi').forEach(sync);
  new MutationObserver(() => root.querySelectorAll<HTMLElement>('.multi').forEach(sync)).observe(root, {
    childList: true,
    subtree: true,
  });

  root.addEventListener('input', (event) => {
    const input = event.target as HTMLElement;
    if (input.matches('.multi__input')) show(input.closest<HTMLElement>('.multi')!);
  });

  root.addEventListener('mousedown', (event) => {
    if ((event.target as HTMLElement).closest('.multi .combo__option')) event.preventDefault(); // keep focus
  });

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const option = target.closest<HTMLElement>('.multi .combo__option');
    if (option) return add(Number(option.dataset.index));
    const remove = target.closest<HTMLElement>('.multi__remove');
    if (remove) {
      const multi = remove.closest<HTMLElement>('.multi')!;
      const value = remove.closest<HTMLElement>('.multi__chip')!.dataset.value;
      update(multi, selected(multi).filter((v) => v !== value));
      parts(multi).input.focus();
    }
  });

  root.addEventListener('keydown', (event) => {
    const input = event.target as HTMLInputElement;
    if (!input.matches('.multi__input')) return;
    const multi = input.closest<HTMLElement>('.multi')!;
    const isOpen = open?.multi === multi;
    const count = open?.items.length ?? 0;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) show(multi);
      else activate(Math.min(open!.active + 1, count - 1));
    } else if (event.key === 'ArrowUp' && isOpen) {
      event.preventDefault();
      activate(Math.max(open!.active - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault(); // never submit the form from here
      if (isOpen && open!.active >= 0) add(open!.active);
    } else if (event.key === 'Backspace' && !input.value) {
      const values = selected(multi);
      if (values.length) update(multi, values.slice(0, -1));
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
    if (!next || !open.multi.contains(next)) close();
  });
}

function chips(values: string[]): string {
  return values
    .map(
      (v) => `
        <li class="multi__chip" data-value="${escape(v)}">
          <span>${escape(v)}</span>
          <button type="button" class="multi__remove" aria-label="Remover ${escape(v)}">✕</button>
        </li>`,
    )
    .join('');
}
