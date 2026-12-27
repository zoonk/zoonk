import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { getRound } from "@zoonk/core/schools/rounds/get-round";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { isUuid } from "@zoonk/utils/uuid";
import { ListIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { WrongKeys } from "./wrong-keys";

/** A key a teacher says is wrong in the test whose results are shown, for its office to look at. */
export async function RoundKeys({ source }: { source: string }) {
  const answer = isUuid(source) ? await getRound(source) : null;
  return answer?.status === "ready" && answer.data && <WrongKeys keys={answer.data.keysToCheck} />;
}

/** From what a grade got in a subject to what it was asked. Nothing for ordinary work. */
export async function RoundQuestions({
  gradeKey,
  source,
  subjectKey,
}: {
  gradeKey: string;
  source: string;
  subjectKey: string;
}) {
  const [t, answer] = await Promise.all([getExtracted(), isUuid(source) ? getRound(source) : null]);

  const tests = answer?.status === "ready" ? (answer.data?.round.tests ?? []) : [];
  const test = tests.find((one) => one.gradeKey === gradeKey && one.subjectKey === subjectKey);

  return (
    test && (
      <LearnLink
        className={buttonVariants({ size: "bar", variant: "outline" })}
        href={getRoundTestPath({ roundId: source, roundTestId: test.id })}
      >
        <ListIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "[question-label] The questions of a test.", message: "Questions" })}
      </LearnLink>
    )
  );
}
