import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getTownPath } from "@/components/results/results-path";
import { DraftRound } from "@/components/rounds/draft-round";
import { GivenRound } from "@/components/rounds/given-round";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRoundPath } from "@/lib/rounds/round-paths";
import { getRound } from "@zoonk/core/schools/rounds/get-round";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/results/rounds/[roundId]">;

async function getBack() {
  const t = await getExtracted();

  return {
    href: "/results",
    label: t({ description: "How the whole school is doing.", message: "Results" }),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { roundId } = await params;
  const answer = isUuid(roundId) ? await getRound(roundId) : null;
  const title = answer?.status === "ready" ? answer.data?.round.title : null;
  return { title: title ?? (await getBack()).label };
}

async function Round({ params }: Props) {
  const { roundId } = await params;

  if (!isUuid(roundId)) {
    notFound();
  }

  const [answer, back] = await Promise.all([getRound(roundId), getBack()]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getRoundPath(roundId)} />;
  }

  const page = readyOrMissing(answer) ?? notFound();
  const { progress, round } = page;

  // From then on it's one of the town's results, beside the others.
  if (progress && round.isOver && round.isTown) {
    return redirect({ href: getTownPath({ source: roundId }), locale: await getAppLocale() });
  }

  if (progress) {
    return <GivenRound back={back} page={{ ...page, progress }} />;
  }

  const words = await getSchoolWords({ language: await getAppLocale(), schoolId: round.schoolId });

  return <DraftRound back={back} gradeLabel={words?.grade ?? ""} page={page} />;
}

export default async function RoundPage(props: Props) {
  return (
    <ListPage back={await getBack()}>
      <Round {...props} />
    </ListPage>
  );
}
