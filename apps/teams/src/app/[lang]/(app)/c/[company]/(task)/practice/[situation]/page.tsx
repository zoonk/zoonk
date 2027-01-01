import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { StartScreen } from "@/components/practice/start-screen";
import { getMyCompany } from "@/lib/my-company";
import { getSituationPage, getSituationToPractice } from "@/lib/my-practice";
import { leadsPeople, runsCompany } from "@/lib/places";
import { getSituationPagePath } from "@/lib/practice-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/[situation]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Situation(props: Props) {
  const [{ company, situation, situationId, workId }, mine] = await Promise.all([
    getSituationToPractice(props),
    getMyCompany(props.params),
  ]);

  const page = mine && runsCompany(mine) ? await getSituationPage({ company, situationId }) : null;
  const hasPage = mine !== null && (leadsPeople(mine) || mine.role !== "learns");

  return (
    <FreshVisit>
      <StartScreen
        company={company}
        currency={page?.status === "ready" ? page.data.costs.currency : null}
        pageHref={hasPage ? getSituationPagePath({ company, situationId }) : null}
        situation={situation}
        situationId={situationId}
        workId={workId}
      />
    </FreshVisit>
  );
}

export default function SituationPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Situation {...props} />
    </Suspense>
  );
}
