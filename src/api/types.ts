// Domain model. `Counter` mirrors the JSON Schema in public.counter_schema()
// (supabase/migrations/*_counters.sql) — keep both in sync.

export type CounterType = 'squad' | 'fleet';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Team {
  leader: string;
  members?: string[];
  /** Lowercase kebab-case search tags: acronyms and nicknames (e.g. "jmk"). */
  tags?: string[];
}

export interface DefenseTeam extends Team {
  /** Factions from the units' faction list (e.g. "First Order"); shown under the leader, searchable. */
  factions?: string[];
}

export interface OffenseTeam extends Team {
  /** Stable id (lowercase letters/digits), so votes survive edits and reordering. */
  id: string;
  /** Only set when the guild has said how hard the fight is. */
  difficulty?: Difficulty;
  /** Which defense variant this counter is for, e.g. "sem CAT". */
  condition?: string;
  /** The guild hasn't confirmed this counter in TW yet. */
  untested?: boolean;
  minGear?: string;
  notes?: string;
}

export interface Counter {
  id: string;
  type: CounterType;
  defense: DefenseTeam;
  /** General tips for attacking this defense (kill order, datacrons to check). */
  notes?: string;
  offense: OffenseTeam[];
  /** Teams the guild says not to use against this defense, with the reason. */
  avoid?: string[];
}

export interface CounterQuery {
  /** Free text; every word must match the enemy team's leader, a member, a tag or a faction. */
  text?: string;
  type?: CounterType;
  /** The enemy team must have this faction (e.g. "Galactic Legend"). */
  faction?: string;
  /** The enemy team must not have this faction. */
  excludeFaction?: string;
}

export type MemberRole = 'leader' | 'officer' | 'member';

/** A guild member as the app sees them once logged in. Mirrors schema/members.schema.json. */
export interface Member {
  id: string;
  name: string;
  role: MemberRole;
}

/** An official character or ship name with its portrait and factions, from swgoh.gg. */
export interface Unit {
  name: string;
  kind: 'character' | 'ship';
  image: string;
  factions: string[];
}

/** A counter as stored, with who last changed it. `updatedAt` is also its version for saving. */
export interface StoredCounter {
  counter: Counter;
  updatedAt: string;
  /** Display name of the last editor; null for rows imported before editing existed. */
  updatedBy: string | null;
  /** Feedback per offense team id (absent = no votes yet). */
  votes: Record<string, VoteTally>;
}

/** 1 = "Funcionou", 0 = "Talvez funcione" (e.g. weak teams, not sure), -1 = "Não funcionou". */
export type Vote = 1 | 0 | -1;

/** Vote counts for one offense team, and the viewer's own vote. */
export interface VoteTally {
  up: number;
  maybe: number;
  down: number;
  mine: Vote | null;
}
