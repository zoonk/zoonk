import "server-only";
import { getPersonTie } from "@zoonk/core/people/following/follow-person";
import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { getOwnPage } from "@zoonk/core/people/profile/get-own-page";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { getPublicPerson } from "@zoonk/core/people/public/get-public-person";
import { listBlockedPeople } from "@zoonk/core/people/safety/block";
import { OWN_PAGE_PATH, getPersonHref } from "@zoonk/learner-web/people/person-href";
import { OWN_PAGE_KEY } from "./person-path";

export type ReadProfile =
  | { home: string; kind: "own"; page: OwnPage }
  | { isFollowing: boolean | null; kind: "person"; person: PublicPerson }
  | { kind: "blocked"; name: string }
  | { kind: "gate" | "notFound" };

async function readOwn(): Promise<ReadProfile> {
  const own = await getOwnPage();

  if (own.status !== "ready") {
    return { kind: "gate" };
  }

  const { username } = own.page;
  return { home: username ? getPersonHref(username) : OWN_PAGE_PATH, kind: "own", page: own.page };
}

/**
 * Whose page an address is, to whoever asks: one's own with everything on it, or somebody else's as
 * others see it. A page nobody else may see is there only for its owner.
 */
export async function readProfile(username: string): Promise<ReadProfile> {
  if (username === OWN_PAGE_KEY) {
    return readOwn();
  }

  const tie = await getPersonTie(username);

  // Their page is gone for whoever blocked them too, so this is where they find that out.
  if (tie.status === "notFound") {
    const blocked = await listBlockedPeople();

    const person =
      blocked.status === "ready" && blocked.people.find((other) => other.username === username);

    if (person) {
      return { kind: "blocked", name: person.name };
    }
  }

  if (tie.status === "unauthorized" || (tie.status === "ready" && !tie.isOwn)) {
    const person = await getPublicPerson(username);

    return person
      ? { isFollowing: tie.status === "ready" ? tie.following : null, kind: "person", person }
      : { kind: "notFound" };
  }

  const own = await getOwnPage();

  return own.status === "ready" && own.page.username === username
    ? { home: getPersonHref(username), kind: "own", page: own.page }
    : { kind: "notFound" };
}
