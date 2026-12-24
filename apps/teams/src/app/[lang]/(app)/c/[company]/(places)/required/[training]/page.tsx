import { RequirementView, canGive, getGiveFrom } from "@/components/required/requirement";
import { RequirementMenu } from "@/components/required/requirement-menu";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getRequirement } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getRequiredTitle() };
}

/** Whoever leads a team sees their own people here, and has no list of the company's to go back to. */
async function Requirement({ params }: Pick<Props, "params">) {
  const [t, mine, { training }] = await Promise.all([getExtracted(), getMyCompany(params), params]);

  if (!mine) {
    notFound();
  }

  const { address, role } = mine;
  const required = await getRequirement(address, training);
  const runs = role === "runs" || role === "owns";
  const { cardId, isOwnCourse, taught } = required;

  const lessons =
    cardId && !isOwnCourse && taught === "here"
      ? await listOurLessons({ cardId, locale: await getAppLocale() })
      : null;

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
                  description: "[button] Opens the proof that people took this training.",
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
          ? { href: getRequiredPath(address), label: await getRequiredTitle() }
          : { href: getCompanyPath(address, "/team"), label: t("My team") }
      }
      className="gap-9"
      title={required.title}
    >
      <RequirementView company={address} lessons={lessons} required={required} runs={runs} />
    </PlaceChildPage>
  );
}

export default function RequirementPage({ params }: Props) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Requirement params={params} />
    </Suspense>
  );
}
