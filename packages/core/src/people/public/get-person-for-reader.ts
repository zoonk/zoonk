import "server-only";
import { normalizeUsername } from "@zoonk/auth/username-rules";
import { getHiddenUsernames } from "../safety/hidden-people";
import { type PublicPerson, type PublicProject, type PublicSkill } from "./contract";
import { getPublicPerson, getPublicProject, getPublicSkill } from "./get-public-person";

/** Null as well when the reader and this person blocked one another. */
async function unlessHidden<Found>(username: string, found: Found | null): Promise<Found | null> {
  const hidden = found ? await getHiddenUsernames() : [];
  return hidden.includes(normalizeUsername(username)) ? null : found;
}

/** Somebody's public page as whoever asks may see it, signed in or not. */
export async function getPersonForReader(username: string): Promise<PublicPerson | null> {
  return unlessHidden(username, await getPublicPerson(username));
}

export async function getProjectForReader(input: {
  projectId: string;
  username: string;
}): Promise<PublicProject | null> {
  return unlessHidden(input.username, await getPublicProject(input));
}

export async function getSkillForReader(input: {
  skillId: string;
  username: string;
}): Promise<PublicSkill | null> {
  return unlessHidden(input.username, await getPublicSkill(input));
}
