import { RequirementView, canGive, getGiveFrom } from "@/components/required/requirement";
import { RequirementMenu } from "@/components/required/requirement-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getWritingCost } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import { getRequiredPath } from "@/lib/required-paths";
import { getRequirement } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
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
  const [t, mine, { training }, query] = await Promise.all([
    getExtracted(),
    getMyCompany(params),
    params,
    searchParams,
  ]);

  if (!mine) {
    return missing();
  }

  const { address, role } = mine;
  const required = await getRequirement(address, training);
  const runs = runsCompany({ role });
  const { cardId, isOwnCourse, taught } = required;

  const lessons =
    cardId && !isOwnCourse && taught === "here"
      ? await listOurLessons({ cardId, locale: await getAppLocale() })
      : null;

  const cost = required.words ? await getWritingCost(address) : null;

  return (
    <PlaceChildPage
      actions={
        runs && (
          <>
            {required.isGiven && (
              <LearnLink
                className={buttonVariants({ size: "bar", variant: "outline" })}
                href={getRequiredPath(address, `/inspector?training=${training}`)}
              >
                <DownloadIcon aria-hidden="true" data-icon="inline-start" />
                {t({
                  description: "A button. Opens the proof that people took this training.",
                  message: "Proof",
                })}
              </LearnLink>
            )}
            <RequirementMenu
              company={address}
              course={required}
              give={required.isGiven && canGive(required) ? getGiveFrom(required) : undefined}
              today={required.today}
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
      title={required.title}
    >
      <RequirementView
        company={address}
        cost={cost?.status === "ready" ? cost.data : null}
        lessons={lessons}
        required={required}
        runs={runs}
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
