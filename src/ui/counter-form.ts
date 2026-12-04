// Pure conversion between a Counter and the editor's form fields (no DOM), so it can be tested.
import { normalize } from '../api/text.ts';
import type { Counter, CounterType, Difficulty, OffenseTeam, Unit } from '../api/types.ts';

export const GL_TAG = 'galactic-legend';

/** Form fields as typed: lists are one item per line; tags are comma-separated. */
export interface OffenseInput {
  /** Kept through edits and reordering so votes stay attached; '' for a team not saved yet. */
  id: string;
  leader: string;
  members: string;
  condition: string;
  difficulty: Difficulty | '';
  untested: boolean;
  minGear: string;
  notes: string;
}

export interface CounterInput {
  type: CounterType;
  leader: string;
  members: string;
  tags: string;
  galacticLegend: boolean;
  notes: string;
  offense: OffenseInput[];
  avoid: string;
}

export interface BuildContext {
  /** The counter being edited; absent when creating a new one. */
  original?: Counter;
  units: Unit[];
  /** Ids already in use, to refuse a duplicate new team. */
  existingIds: string[];
}

export type BuildResult = { counter: Counter } | { error: string };

export function toInput(counter: Counter): CounterInput {
  const tags = counter.defense.tags ?? [];
  return {
    type: counter.type,
    leader: counter.defense.leader,
    members: lines(counter.defense.members),
    tags: tags.filter((tag) => tag !== GL_TAG).join(', '),
    galacticLegend: tags.includes(GL_TAG),
    notes: counter.notes ?? '',
    offense: counter.offense.map((team) => ({
      id: team.id,
      leader: team.leader,
      members: lines(team.members),
      condition: team.condition ?? '',
      difficulty: team.difficulty ?? '',
      untested: team.untested ?? false,
      minGear: team.minGear ?? '',
      notes: team.notes ?? '',
    })),
    avoid: lines(counter.avoid),
  };
}

export function emptyOffense(): OffenseInput {
  return { id: '', leader: '', members: '', condition: '', difficulty: '', untested: false, minGear: '', notes: '' };
}

export function emptyInput(): CounterInput {
  return {
    type: 'squad',
    leader: '',
    members: '',
    tags: '',
    galacticLegend: false,
    notes: '',
    offense: [emptyOffense()],
    avoid: '',
  };
}

/** Builds the Counter to save, or explains (in pt-PT) what the officer must fix. */
export function buildCounter(input: CounterInput, { original, units, existingIds }: BuildContext): BuildResult {
  const byName = new Map(units.map((unit) => [normalize(unit.name), unit.name]));
  /** The official spelling when the name is a known unit (so its portrait shows), else as typed. */
  const official = (name: string) => byName.get(normalize(name)) ?? name;

  const leaderName = input.leader.trim();
  if (!leaderName) return { error: 'Indica o líder da equipa inimiga.' };
  const offenseInputs = input.offense.filter(({ id: _id, ...fields }) =>
    Object.values(fields).some((v) => v !== '' && v !== false),
  );
  if (!offenseInputs.length) return { error: 'Adiciona pelo menos um counter.' };
  if (offenseInputs.some((team) => !team.leader.trim())) return { error: 'Cada counter precisa de um líder.' };

  const defenseLeader = official(leaderName);
  const id = original?.id ?? slug(defenseLeader);
  if (!id) return { error: 'O nome do líder tem de ter letras ou números.' };
  if (!original && existingIds.includes(id)) {
    return { error: `Já existe uma equipa com o id «${id}». Edita essa equipa, ou muda o líder.` };
  }

  const typedTags = split(input.tags, /,/).map(slug).filter(Boolean);
  // Keep the GL tag where it was, so saving an unchanged team doesn't reorder its tags.
  const glAt = original?.defense.tags?.indexOf(GL_TAG) ?? -1;
  const withGl = !input.galacticLegend
    ? typedTags
    : glAt >= 0
      ? [...typedTags.slice(0, glAt), GL_TAG, ...typedTags.slice(glAt)]
      : [...typedTags, GL_TAG];
  const tags = [...new Set(withGl)];

  const counter: Counter = {
    id,
    type: input.type,
    defense: compact({
      leader: defenseLeader,
      factions: factionsFor(defenseLeader, units, original),
      members: split(input.members),
      tags,
    }) as Counter['defense'],
    ...compact({ notes: input.notes.trim() }),
    offense: offenseInputs.map((team) => {
      return compact({
        id: team.id || newOffenseId(offenseInputs.map((t) => t.id)),
        leader: official(team.leader.trim()),
        members: split(team.members),
        difficulty: team.difficulty || undefined,
        condition: team.condition.trim(),
        untested: team.untested || undefined,
        minGear: team.minGear.trim(),
        notes: team.notes.trim(),
      }) as OffenseTeam;
    }),
    ...compact({ avoid: split(input.avoid) }),
  };
  return { counter };
}

/** The factions of the unit with this name, if it is a known unit. */
export function unitFactions(units: Unit[], name: string): string[] {
  const key = normalize(name.trim());
  return units.find((u) => normalize(u.name) === key)?.factions ?? [];
}

/**
 * A defense's factions are automatic: its leader's factions. A leader that isn't a known unit keeps
 * the factions the team already had, as long as the leader didn't change.
 */
export function factionsFor(leader: string, units: Unit[], original?: Counter): string[] | undefined {
  const factions = unitFactions(units, leader);
  if (factions.length) return factions;
  return original?.defense.leader === leader ? original.defense.factions : undefined;
}

/** A short random id (10 lowercase hex chars) not already used in this counter. */
export function newOffenseId(taken: string[]): string {
  let id: string;
  do id = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  while (taken.includes(id));
  return id;
}

/** Lowercase kebab-case without accents, e.g. "Supreme Leader Kylo Ren" → "supreme-leader-kylo-ren". */
export function slug(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function lines(items: string[] = []): string {
  return items.join('\n');
}

function split(text: string, separator: RegExp = /\r?\n/): string[] {
  return text
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Drops empty strings, empty arrays and undefined, so optional fields are simply absent. */
function compact<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0)),
  ) as Partial<T>;
}
