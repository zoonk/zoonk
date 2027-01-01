import { LessonCards } from "@/components/courses/draft/lesson-cards";
import { LessonsSection } from "@/components/courses/lessons-section";
import { type SeenTraining } from "@/components/courses/seen-training";
import { LawLessons } from "@/components/required/law-lessons";
import { isOurs } from "@/components/required/no-course";
import { type Requirement } from "@/components/required/part-words";
import {
  RequirementView,
  canGive,
  getGiveFrom,
  isTaughtHere,
} from "@/components/required/requirement";
import { RequirementMenu } from "@/components/required/requirement-menu";
import { readShownPeople } from "@/components/required/training-people";
import { getCompanyPath } from "@/lib/company-paths";
import { readLawCourse } from "@/lib/law-course";
import { type LawCourse } from "@/lib/law-course-contract";
import { getMyCompany } from "@/lib/my-company";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { readWords } from "@/lib/read-words";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import { getRequirement } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { getProofPath } from "@/lib/shown-proof";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getRequiredTitle() };
}

/** Our course on its law, or the company's own. */
async function readWhatItTeaches({
  company,
  required: { cardId, id, isOwnCourse, taught },
}: {
  company: string;
  required: Requirement;
}): Promise<{ course: LawCourse | null; own: SeenTraining | null }> {
  if (isOwnCourse) {
    const own = await getTraining({ company, trainingId: id });
    return { course: null, own: own.status === "ready" ? own.data : null };
  }

  const card = cardId && isOurs(taught) ? findLawCard(cardId) : null;
  return { course: card && (await readLawCourse(card, await getAppLocale())), own: null };
}

function WhatItTeaches({
  company,
  course,
  own,
  required: { cardId, picture },
}: Awaited<ReturnType<typeof readWhatItTeaches>> & { company: string; required: Requirement }) {
  if (own) {
    return (
      <LessonsSection>
        <LessonCards company={company} training={own} />
      </LessonsSection>
    );
  }

  return (
    course &&
    cardId && (
      <LawLessons cardId={cardId} company={company} course={course} isRow picture={picture} />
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
  const required = await getRequirement(address, training);
  const runs = runsCompany({ role });
  const { cardId, id, isGiven, isOwnCourse, isReady, lawSchedule, title, today, words } = required;
  const card = cardId ? findLawCard(cardId) : null;

  const [cost, { course, own }] = await Promise.all([
    words ? getWritingCost({ company: address }) : null,
    readWhatItTeaches({ company: address, required }),
  ]);

  const schedules = card?.schedules ?? [];

  return (
    <PlaceChildPage
      actions={
        runs && (
          <>
            {required.recorded > 0 && (
              <LearnLink
                className={buttonVariants({ size: "bar", variant: "outline" })}
                href={getProofPath(address, { trainingIds: [training] })}
              >
                <DownloadIcon aria-hidden="true" data-icon="inline-start" />
                <span className="max-sm:sr-only">
                  {t({
                    description: "A button. Opens the proof that people took this training.",
                    message: "Proof",
                  })}
                </span>
              </LearnLink>
            )}
            <RequirementMenu
              company={address}
              course={{ id, isOwnCourse, title }}
              give={isGiven && canGive(required) ? getGiveFrom(required) : undefined}
              hasLessons={isReady && isTaughtHere(required)}
              picked={lawSchedule}
              schedules={schedules.map((schedule) => ({
                id: schedule.id,
                words: readWords(schedule.words, locale),
              }))}
              today={today}
            />
          </>
        )
      }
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
        course={course}
        required={required}
        runs={runs}
        shown={readShownPeople(query)}
      >
        <WhatItTeaches company={address} course={course} own={own} required={required} />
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
