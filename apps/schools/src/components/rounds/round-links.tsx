import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { getRound } from "@zoonk/core/schools/rounds/get-round";
import { isUuid } from "@zoonk/utils/uuid";
import { WrongKeys } from "./wrong-keys";

/** A key a teacher says is wrong in the test whose results are shown, for its office to look at. */
export async function RoundKeys({ source }: { source: string }) {
  const answer = isUuid(source) ? await getRound(source) : null;
  return answer?.status === "ready" && answer.data && <WrongKeys keys={answer.data.keysToCheck} />;
}

/** What a test asked one grade in one subject. Nothing for ordinary work. */
export async function findRoundTestPath({
  gradeKey,
  source,
  subjectKey,
}: {
  gradeKey: string;
  source: string;
  subjectKey: string;
}): Promise<string | undefined> {
  const answer = isUuid(source) ? await getRound(source) : null;
  const tests = answer?.status === "ready" ? (answer.data?.round.tests ?? []) : [];
  const test = tests.find((one) => one.gradeKey === gradeKey && one.subjectKey === subjectKey);
  return test && getRoundTestPath({ roundId: source, roundTestId: test.id });
}
