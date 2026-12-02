import { normalize } from './text';
import type { Member, MemberRole } from './types';

/**
 * Facade over member login. The UI only talks to this interface, so the static members file can
 * later be swapped for a real backend (server-side password checks and sessions) without touching
 * the UI.
 */
export interface AuthApi {
  /** Returns the member when name and password match, otherwise null. Starts a session on success. */
  login(name: string, password: string): Promise<Member | null>;
  /** The member from a previous session, if they are still in the guild. */
  restoreSession(): Promise<Member | null>;
  logout(): void;
}

interface MemberRecord extends Member {
  passwordHash: string;
}

interface MembersFile {
  updated: string;
  members: MemberRecord[];
}

const SESSION_KEY = 'lpc.memberId';

/**
 * Checks credentials against the static members.json, which holds SHA-256("<id>:<allyCode>").
 * For now the password is the ally code; dashes and spaces are ignored so "123-456-789" also works.
 * This only keeps casual visitors out: the file and the counters are public, and ally codes are
 * public on swgoh.gg. Real protection needs the backend.
 */
class JsonAuthApi implements AuthApi {
  private file?: Promise<MembersFile>;

  constructor(private readonly url: string) {}

  async login(name: string, password: string): Promise<Member | null> {
    const { members } = await this.load();
    const record = members.find((m) => normalize(m.name.trim()) === normalize(name.trim()));
    if (!record || (await hash(`${record.id}:${password.replace(/\D/g, '')}`)) !== record.passwordHash) {
      return null;
    }
    localStorage.setItem(SESSION_KEY, record.id);
    return toMember(record);
  }

  async restoreSession(): Promise<Member | null> {
    const id = localStorage.getItem(SESSION_KEY);
    if (!id) return null;
    const record = (await this.load()).members.find((m) => m.id === id);
    if (!record) this.logout(); // no longer in the guild
    return record ? toMember(record) : null;
  }

  logout(): void {
    localStorage.removeItem(SESSION_KEY);
  }

  private load(): Promise<MembersFile> {
    this.file ??= fetch(this.url).then((res) => {
      if (!res.ok) throw new Error(`Failed to load members (${res.status})`);
      return res.json() as Promise<MembersFile>;
    });
    // Allow a retry after a failed load (e.g. flaky mobile connection).
    this.file.catch(() => (this.file = undefined));
    return this.file;
  }
}

function toMember({ id, name, role }: { id: string; name: string; role: MemberRole }): Member {
  return { id, name, role };
}

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const authApi: AuthApi = new JsonAuthApi(`${import.meta.env.BASE_URL}data/members.json`);
