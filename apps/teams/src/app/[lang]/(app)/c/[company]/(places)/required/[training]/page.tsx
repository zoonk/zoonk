import { LessonCards } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { type SeenTraining } from "@/components/courses/seen-training";
import { LawLessons } from "@/components/required/law-lessons";
import { type Requirement } from "@/components/required/part-words";
import { RequirementView } from "@/components/required/requirement";
import { RequirementActions } from "@/components/required/requirement-actions";
import { readShownPeople } from "@/components/required/training-people";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import { getRequirement } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getRequiredTitle() };
}

async function readOwn({
  company,
  required: { id, isOwnCourse },
}: {
  company: string;
  required: Requirement;
}): Promise<SeenTraining | null> {
  const own = isOwnCourse ? await getTraining({ company, trainingId: id }) : null;
  return own?.status === "ready" ? own.data : null;
}

/** The company's own course, or ours on its law. */
function WhatItTeaches({
  company,
  own,
  required,
}: {
  company: string;
  own: SeenTraining | null;
  required: Requirement;
}) {
  const { cardId, id, isGiven, ours, picture } = required;

  if (own) {
    return (
      <LessonsSection>
        <LessonCards company={company} training={own} />
      </LessonsSection>
    );
  }

  return (
    ours &&
    cardId && (
      <LawLessons
        back={`/required/${id}`}
        cardId={cardId}
        company={company}
        course={ours}
        isGiven={isGiven}
        isRow
        picture={picture}
      />
    )
  );
}

/** Whoever leads a team sees their own people here, and has no list of the company's to go back to. */
async function RequirementFrame({ params, searchParams }: Props) {
  const [t, locale, mine, { training }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMyCompany(params),
    params,
    searchParams,
  ]);

  if (!mine) {
    return missing();
  }

  const { address, color, role } = mine;
  const required = await getRequirement(address, training, locale);
  const runs = runsCompany({ role });

  const [cost, own] = await Promise.all([
    required.words ? getWritingCost({ company: address }) : null,
    readOwn({ company: address, required }),
  ]);

  return (
    <PlaceChildPage
      actions={<RequirementActions company={address} required={required} runs={runs} />}
      back={
        runs
          ? await getRequiredBack({ company: address, query, usual: "required" })
          : {
              href: getCompanyPath(address, "/team"),
              label: t({ description: "The page of the team somebody leads.", message: "Team" }),
            }
      }
      // Drawn beside the law, which starts level with it.
      header={false}
    >
      <RequirementView
        color={color}
        company={address}
        cost={cost?.status === "ready" ? cost.data : null}
        required={required}
        runs={runs}
        shown={readShownPeople(query)}
      >
        <WhatItTeaches company={address} own={own} required={required} />
      </RequirementView>
    </PlaceChildPage>
  );
}

export default function RequirementPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <RequirementFrame {...props} />
    </Suspense>
  );
}
