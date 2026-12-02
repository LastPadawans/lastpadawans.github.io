import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Member } from './types';

/** Why a signed-in Discord account was refused. */
export type AccessDeniedReason = 'not_in_server' | 'no_role' | 'no_discord';

export type SessionState =
  | { status: 'signed-out' }
  | { status: 'member'; member: Member }
  | { status: 'denied'; reason: AccessDeniedReason };

/**
 * Facade over member login. The UI only talks to this interface, so the auth provider can change
 * without touching the UI.
 */
export interface AuthApi {
  /** Leaves the site to sign in with Discord; the browser comes back to the site afterwards. */
  signIn(): Promise<void>;
  /** Finishes a sign-in in progress (if any) and confirms the user is still a guild member. */
  restoreSession(): Promise<SessionState>;
  signOut(): Promise<void>;
}

/** Discord login on Supabase; the check-membership Edge Function confirms roles on the guild server. */
class SupabaseAuthApi implements AuthApi {
  async signIn(): Promise<void> {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: location.origin + import.meta.env.BASE_URL },
    });
    if (error) throw error;
  }

  async restoreSession(): Promise<SessionState> {
    // With the PKCE flow, getSession() also exchanges the ?code= Discord sent back.
    const { data, error } = await supabase.auth.getSession();
    clearAuthParams();
    if (error) throw error;
    if (!data.session) return { status: 'signed-out' };

    const { data: member, error: checkError } = await supabase.functions.invoke<Member>('check-membership');
    if (checkError instanceof FunctionsHttpError && checkError.context.status === 403) {
      const { error: reason } = (await checkError.context.json()) as { error: AccessDeniedReason };
      return { status: 'denied', reason };
    }
    if (checkError) throw checkError;
    return { status: 'member', member: member! };
  }

  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }
}

/** Removes the OAuth ?code= / ?error= Discord appends, so a reload doesn't try to reuse them. */
function clearAuthParams(): void {
  const url = new URL(location.href);
  let changed = false;
  for (const param of ['code', 'error', 'error_code', 'error_description']) {
    if (url.searchParams.has(param)) {
      url.searchParams.delete(param);
      changed = true;
    }
  }
  if (changed) history.replaceState(history.state, '', url);
}

export const authApi: AuthApi = new SupabaseAuthApi();
