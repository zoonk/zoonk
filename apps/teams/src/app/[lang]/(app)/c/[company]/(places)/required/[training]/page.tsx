import {
  RequirementView,
  canGive,
  getGiveFrom,
  isTaughtHere,
} from "@/components/required/requirement";
import { RequirementMenu } from "@/components/required/requirement-menu";
import { readShownPeople } from "@/components/required/training-people";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getWritingCost } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { readWords } from "@/lib/read-words";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import { getRequirement } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { getProofPath } from "@/lib/shown-proof";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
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

/** Whoever leads a team sees their own people here, and has no list of the company's to go back to. */
async function Requirement({ params, searchParams }: Props) {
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
  const cost = words ? await getWritingCost({ company: address }) : null;

  const ours =
    cardId && isGiven && !isOwnCourse && isTaughtHere(required)
      ? await readOurCourse({ cardId, locale })
      : null;

  const schedules = (cardId && findLawCard(cardId)?.schedules) || [];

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
              course={{ cardId, id, isOwnCourse, title }}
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
        ours={ours}
        required={required}
        runs={runs}
        shown={readShownPeople(query)}
      />
    </PlaceChildPage>
  );
}

export default function RequirementPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Requirement {...props} />
    </Suspense>
  );
}
