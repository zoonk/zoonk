import { askSchoolNow } from "@zoonk/core/schools/access/run-school-capability";
import { findPeople } from "@zoonk/core/schools/ask/find-people";
import { findTopics, findTopicsInput } from "@zoonk/core/schools/ask/find-topics";
import { openOwnSearchInput, readOwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { openSearchInput, readSearchStart } from "@zoonk/core/schools/ask/open-search";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { type z } from "zod";

const INVALID = { status: "invalid" } as const;

function askWith<Input extends z.ZodType, Answer>(
  input: Input,
  run: (asked: z.output<Input>) => Promise<Answer>,
) {
  return async (sent: unknown) => {
    const asked = input.safeParse(sent);
    return asked.success ? run(asked.data) : INVALID;
  };
}

const READS: Partial<Record<string, (sent: unknown) => Promise<unknown>>> = {
  own: askWith(openOwnSearchInput, readOwnSearch),
  people: askWith(findPeople.input, (asked) => askSchoolNow(findPeople, asked)),
  start: askWith(openSearchInput, readSearchStart),
  topics: askWith(findTopicsInput, findTopics),
};

/**
 * What the search box looks up, each by itself, so a person never waits for the library. The words go in
 * the body: a child's name in an address would be written down by whatever it passes.
 */
export const POST = appPostRoute<{ what: string }>("searchRoute", async (request, { what }) => {
  const read = Object.hasOwn(READS, what) ? READS[what] : undefined;
  return read ? read(await readJsonBody(request)) : INVALID;
});
