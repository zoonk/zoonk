import { type FoundPerson } from "@zoonk/core/schools/ask/find-people";
import { type FoundTopics } from "@zoonk/core/schools/ask/find-topics";
import { type OwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { type SearchStart } from "@zoonk/core/schools/ask/open-search";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";

type Sent = { schoolId: string; typed: string };
type Answered<Data> = { data: Data; status: "ready" } | { status: "notFound" | "signedOut" };

/** What it answers, `nothing` for what isn't this person's to look for, or null when it didn't get through. */
async function look<Data, Nothing>({
  nothing,
  sent,
  what,
}: {
  nothing: Nothing;
  sent: object;
  what: "own" | "people" | "start" | "topics";
}): Promise<Data | Nothing | null> {
  const answer = await postToApp<Answered<Data>>({ body: sent, path: `/api/search/${what}` });

  if (!answer) {
    return null;
  }

  return answer.status === "ready" ? answer.data : nothing;
}

export function readStart(sent: { language: string; schoolId: string }) {
  return look<SearchStart, null>({ nothing: null, sent, what: "start" });
}

export function readOwn(sent: { language: string }) {
  return look<OwnSearch, null>({ nothing: null, sent, what: "own" });
}

export async function lookForPeople(sent: Sent): Promise<FoundPerson[] | null> {
  const nothing: { people: FoundPerson[] } = { people: [] };
  const found = await look<typeof nothing, typeof nothing>({ nothing, sent, what: "people" });
  return found?.people ?? null;
}

export async function lookForTopics(sent: Sent): Promise<FoundTopics["items"]> {
  const nothing: FoundTopics = { items: [] };
  const found = await look<FoundTopics, FoundTopics>({ nothing, sent, what: "topics" });
  return found?.items ?? [];
}
