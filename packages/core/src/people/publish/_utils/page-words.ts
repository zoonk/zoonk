import { type TransactionClient, db } from "@zoonk/db";
import { wordsOf } from "../../profile/_utils/shown-words";
import { type PageWord } from "../../safety/refused-words";

const SHOWN = { where: { isShown: true } } as const;

/**
 * Every word of theirs that publishing would put in front of others. What they learned here is named
 * by us. Null for an account that's gone.
 */
export async function readPageWords({
  client = db,
  userId,
}: {
  client?: TransactionClient;
  userId: string;
}): Promise<PageWord[] | null> {
  const user = await client.query.users.findFirst({
    columns: { name: true, username: true },
    where: { id: userId },
    with: {
      interests: SHOWN,
      profile: true,
      profileLinks: SHOWN,
      profileRoles: SHOWN,
      profileSkills: SHOWN,
      projects: SHOWN,
    },
  });

  if (!user) {
    return null;
  }

  const { profile } = user;

  const top = [
    { id: "name", text: user.name },
    { id: "username", text: user.username },
    { id: "line", text: profile?.line },
    { id: "place", text: profile?.showsPlace ? profile.place : null },
    { id: "contact", text: profile?.contact },
  ];

  return [
    ...top.flatMap(({ id, text }) => (text ? [{ id, text }] : [])),
    ...user.profileLinks.flatMap((row) => wordsOf("links", row)),
    ...user.profileRoles.flatMap((row) => wordsOf("roles", row)),
    ...user.projects.flatMap((row) => wordsOf("projects", row)),
    ...user.profileSkills.flatMap((row) => wordsOf("skills", row)),
    ...user.interests.flatMap((row) => wordsOf("interests", row)),
  ];
}
