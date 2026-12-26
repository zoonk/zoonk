import { StepPage } from "@/components/steps/step-page";
import { AskNeed } from "@/components/try/ask-need";
import { GiveBar, GivePrice } from "@/components/try/give-bar";
import { TeamsHome } from "@/components/try/teams-home";
import { TriedCourse } from "@/components/try/tried-course";
import { TriedLanguage } from "@/components/try/tried-language";
import { TriedPractice } from "@/components/try/tried-practice";
import { findGivingCompany } from "@/lib/giving-company";
import { NEED_PARAM } from "@/lib/site-paths";
import { findVisit } from "@/lib/visit";
import { type SeenTry, seeTried } from "@zoonk/core/teams/try/see-tried";
import { toTitle } from "@zoonk/core/teams/try/tried";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of the page that shows what a team would get, before any account.",
      message: "Try it",
    }),
  };
}

function Tried({ need, ...seen }: SeenTry & { need: string }) {
  switch (seen.kind) {
    case "practice":
      return <TriedPractice need={need} page={seen.page} readyId={seen.readyId} />;
    case "course":
      return <TriedCourse {...seen} need={need} />;
    case "language":
      return <TriedLanguage language={seen.language} />;
    default:
      return seen satisfies never;
  }
}

/** It only reads: a model is asked by the box's press, never by this page. */
async function Start({ searchParams }: Pick<Props, "searchParams">) {
  const [query, locale] = await Promise.all([searchParams, getAppLocale()]);
  const typed = query[NEED_PARAM];

  const { need, visit } = await findVisit({
    locale,
    need: typeof typed === "string" ? typed : null,
  });

  const seen = visit && (await seeTried({ locale, tried: visit.tried }));

  if (!seen) {
    return <AskNeed need={need} />;
  }

  const company = await findGivingCompany();

  return (
    <StepPage
      bar={<GiveBar company={company} isSecond={seen.kind === "practice"} need={need} />}
      mark={<TeamsHome />}
      title={seen.kind === "course" ? seen.title : toTitle(need)}
      wide={seen.kind === "practice"}
    >
      <Tried {...seen} need={need} />
      {!company && <GivePrice />}
    </StepPage>
  );
}

export default function StartPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Start searchParams={searchParams} />
    </Suspense>
  );
}
