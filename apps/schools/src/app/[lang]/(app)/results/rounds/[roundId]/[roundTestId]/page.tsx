import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { RoundTestScreen } from "@/components/rounds/round-test";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRoundTestPath } from "@/lib/rounds/round-paths";
import { getQuestionShares } from "@zoonk/core/schools/results/get-results";
import { getRound, getRoundTest } from "@zoonk/core/schools/rounds/get-round";
import { getRoundTestStart } from "@zoonk/core/schools/rounds/make-round";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/rounds/[roundId]/[roundTestId]">;

async function getTitle() {
  const t = await getExtracted();
  return t({ description: "[question-label] The questions of a test.", message: "Questions" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function RoundTest({ params }: Props) {
  const { roundId, roundTestId } = await params;

  if (!isUuid(roundId) || !isUuid(roundTestId)) {
    notFound();
  }

  const answer = await getRoundTest(roundTestId);

  if (answer.status === "signedOut") {
    return <SignInGate next={getRoundTestPath({ roundId, roundTestId })} />;
  }

  const test = readyOrMissing(answer) ?? notFound();

  if (test.roundId !== roundId) {
    notFound();
  }

  // Only once classes have it can a teacher say a key is wrong.
  const answered = test.isGiven ? await getRound(roundId) : null;
  const round = answered?.status === "ready" ? answered.data : null;
  const { isOver, schoolId } = test;

  const shares =
    round && isOver
      ? await getQuestionShares({ isTown: round.round.isTown, roundTestId, schoolId })
      : {};

  const wrongKeys = round?.wrongKeys ?? [];
  const isToFill = test.mayChange && !test.isGiven && test.questions.length === 0;
  const start = isToFill ? readyOrMissing(await getRoundTestStart(roundTestId)) : null;

  return <RoundTestScreen shares={shares} start={start} test={test} wrongKeys={wrongKeys} />;
}

export default async function RoundTestPage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage
      back={{
        href: "/results",
        label: t({ description: "How the whole school is doing.", message: "Results" }),
      }}
    >
      <RoundTest {...props} />
    </ListPage>
  );
}
