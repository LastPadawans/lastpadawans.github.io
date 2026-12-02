// Confirms on the guild Discord server that the signed-in user is a member, records their role in
// `memberships`, and returns it. Called by the site on every login and every visit.
//
// Responses: 200 { id, name, role } · 403 { error: 'not_in_server' | 'no_role' | 'no_discord' }
// · 502 { error: 'discord_unavailable' } when Discord fails and no check from the last 24 h exists.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { GUILD_ID, roleFor } from './roles.ts';

const RECHECK_GRACE_MS = 24 * 60 * 60 * 1000;

interface DiscordGuildMember {
  nick: string | null;
  roles: string[];
  user: { username: string; global_name: string | null };
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (_req, ctx) => {
    const userId = ctx.userClaims!.id;
    const admin = ctx.supabaseAdmin;

    // Read the Discord ID from the identity Discord itself provided: user metadata is editable by
    // the user, so trusting it would let anyone claim an officer's Discord account.
    const { data: userData, error: userError } = await admin.auth.admin.getUserById(userId);
    if (userError) throw userError;
    const discordId = userData.user.identities?.find((i) => i.provider === 'discord')?.identity_data?.sub;
    if (typeof discordId !== 'string') return Response.json({ error: 'no_discord' }, { status: 403 });

    const res = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${discordId}`, {
      headers: { Authorization: `Bot ${Deno.env.get('DISCORD_BOT_TOKEN')}` },
    });

    if (res.status === 404) return deny(userId, 'not_in_server');

    if (!res.ok) {
      // Discord is down or rate-limiting: fall back to a recent confirmation, if any.
      console.error(`Discord returned ${res.status} for member ${discordId}`);
      const { data: previous } = await admin
        .from('memberships')
        .select('name, role, checked_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (previous && Date.now() - Date.parse(previous.checked_at) < RECHECK_GRACE_MS) {
        return Response.json({ id: userId, name: previous.name, role: previous.role });
      }
      return Response.json({ error: 'discord_unavailable' }, { status: 502 });
    }

    const member = (await res.json()) as DiscordGuildMember;
    const role = roleFor(member.roles);
    if (!role) return deny(userId, 'no_role');

    const name = member.nick ?? member.user.global_name ?? member.user.username;
    const { error } = await admin.from('memberships').upsert({
      user_id: userId,
      discord_id: discordId,
      name,
      role,
      checked_at: new Date().toISOString(),
    });
    if (error) throw error;

    return Response.json({ id: userId, name, role });

    /** Removes any stored membership so a member who left loses access straight away. */
    async function deny(id: string, reason: 'not_in_server' | 'no_role'): Promise<Response> {
      const { error } = await admin.from('memberships').delete().eq('user_id', id);
      if (error) throw error;
      return Response.json({ error: reason }, { status: 403 });
    }
  }),
};
