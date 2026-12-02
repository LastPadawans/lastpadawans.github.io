// Discord server and roles of The Last Padawans. IDs are public (not secrets).
export const GUILD_ID = '1397691989369032815';

export type MemberRole = 'leader' | 'officer' | 'member';

/** Discord role ID → app role, highest privilege first. */
const ROLE_BY_DISCORD_ID: [string, MemberRole][] = [
  ['1511469459087429732', 'leader'], // Lider
  ['1423237058763423754', 'officer'], // Officer
  ['1423330924011061419', 'member'], // Padawans
];

/** The highest app role among a member's Discord roles, or null if they have none of ours. */
export function roleFor(discordRoleIds: string[]): MemberRole | null {
  return ROLE_BY_DISCORD_ID.find(([id]) => discordRoleIds.includes(id))?.[1] ?? null;
}
