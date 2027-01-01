import { SettleStillRight } from "@/components/courses/draft/settle-still-right";
import { getCompanyPath } from "@/lib/company-paths";
import { getKeptCourse } from "@/lib/keep-right";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { KeptLessons } from "./kept-lessons";

/** For whoever keeps it right and does nothing else with it: its lessons, and the one question. */
export async function KeptPage({ company, trainingId }: { company: string; trainingId: string }) {
  const [t, { fixer, isAsked, lessons, title }] = await Promise.all([
    getExtracted(),
    getKeptCourse({ company, trainingId }),
  ]);

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company),
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
      }}
      title={title}
    >
      {isAsked && (
        <SettleStillRight
          company={company}
          cost={null}
          fixer={fixer}
          leadsTo={getCompanyPath(company)}
          trainingId={trainingId}
        />
      )}
      <KeptLessons company={company} lessons={lessons} trainingId={trainingId} />
    </PlaceChildPage>
  );
}
