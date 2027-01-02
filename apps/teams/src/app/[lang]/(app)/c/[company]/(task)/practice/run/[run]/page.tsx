import { ColleagueAnswers, ColleaguePlays } from "@/components/practice/colleague-screens";
import { OtherPhone } from "@/components/practice/other-phone";
import { PracticeScreen } from "@/components/practice/practice-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { WaitForColleague } from "@/components/practice/wait-for-colleague";
import { getCompanyPath } from "@/lib/company-paths";
import { getColleaguePart, getPractice } from "@/lib/my-practice";
import { getJoinPath } from "@/lib/practice-paths";
import { missing } from "@/lib/ready-or-missing";
import { getThisOrigin } from "@/lib/this-origin";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/run/[run]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function ColleagueRun({
  company,
  isStarted,
  practice,
  runId,
}: {
  company: string;
  /** Whoever started it didn't wait for the other phone. */
  isStarted: boolean;
  practice: SeenPractice;
  runId: string;
}) {
  const { code, end, partner, side, title } = practice;

  if (end) {
    return missing();
  }

  if (code && !isStarted) {
    const [t, origin] = await Promise.all([getExtracted(), getThisOrigin()]);
    const url = `${origin}${getJoinPath({ code, company })}`;

    return (
      <>
        <OtherPhone
          code={code}
          exitHref={getCompanyPath(company, "/practice")}
          qr={
            <QrCode
              className="size-56 rounded-2xl bg-white p-2"
              label={t("The code for the other phone")}
              url={url}
            />
          }
          startHref={getCompanyPath(company, `/practice/run/${runId}?started=1`)}
          title={title}
          url={url}
        />
        <WaitForColleague />
      </>
    );
  }

  if (side !== "play") {
    return <ColleagueAnswers company={company} practice={practice} runId={runId} />;
  }

  const part = await getColleaguePart({ company, runId });

  return part.status === "ready" ? (
    <ColleaguePlays company={company} part={part.data} partner={partner} runId={runId} />
  ) : (
    missing()
  );
}

async function Run({ params, searchParams }: Props) {
  const [{ company, run: runId }, { started }] = await Promise.all([params, searchParams]);
  const found = await getPractice({ company, runId });

  if (found.status !== "ready") {
    return missing();
  }

  if (found.data.channel === "colleague") {
    return (
      <ColleagueRun
        company={company}
        isStarted={started !== undefined}
        practice={found.data}
        runId={runId}
      />
    );
  }

  return <PracticeScreen company={company} key={runId} practice={found.data} runId={runId} />;
}

export default function PracticeRunPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Run {...props} />
    </Suspense>
  );
}
