import "server-only";
import { loadPublicPage } from "./_utils/public-page";
import { type PublicPerson, type PublicProject, type PublicSkill } from "./contract";

/**
 * Somebody's page as anyone may see it, the only way any page or operation shows one. Null while it's
 * private or taken down, for a banned or closed account, and for a name nobody has.
 */
export async function getPublicPerson(username: string): Promise<PublicPerson | null> {
  const page = await loadPublicPage(username);
  return page?.person ?? null;
}

/** Null for a hidden project, as for one that never was. */
export async function getPublicProject({
  projectId,
  username,
}: {
  projectId: string;
  username: string;
}): Promise<PublicProject | null> {
  const page = await loadPublicPage(username);
  return page?.projects.find(({ id }) => id === projectId) ?? null;
}

/** Null for a hidden skill, as for one that never was. */
export async function getPublicSkill({
  skillId,
  username,
}: {
  skillId: string;
  username: string;
}): Promise<PublicSkill | null> {
  const page = await loadPublicPage(username);
  return page?.skills.find(({ id }) => id === skillId) ?? null;
}
