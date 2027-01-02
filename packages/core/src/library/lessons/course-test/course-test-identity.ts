import { scopeCompanyKey } from "@zoonk/utils/identity-key";

const TEST_KEY = "course-test:";

/** One of ours for a law keeps its own name, in ours and in a company's copy. */
const TEST_PATTERN = /(?:^|:)(?:course-test:[\da-f-]{36}|teams-law:[\w-]+:check)$/u;

/** The questions at the end of a company's own course: its newest ones, named by the course. */
export function getCourseTestKey({
  id,
  organizationId,
}: {
  /** The course, or an earlier test's own id once a newer one takes its name. */
  id: string;
  organizationId: string;
}): string {
  return scopeCompanyKey({ key: `${TEST_KEY}${id}`, organizationId, teamOnly: true });
}

export function isCourseTestKey(identityKey: string): boolean {
  return TEST_PATTERN.test(identityKey);
}
