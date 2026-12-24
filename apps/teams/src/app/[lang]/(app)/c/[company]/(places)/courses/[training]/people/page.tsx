import { ProgressNames } from "@/components/results/progress";
import { getProgressPath, getTrainingPath } from "@/lib/lead-paths";
import { getProgressNames } from "@/lib/lead-reads";
import { WORK_STATES } from "@zoonk/core/teams/results/_utils/work-state";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/people">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("People") };
}

async function Names({ params, searchParams }: Props) {
  const [t, { company, training: trainingId }, asked] = await Promise.all([
    getExtracted(),
    params,
    searchParams,
  ]);

  const state = WORK_STATES.find((item) => item === asked.state);
  const about = asked.about === "news" ? "news" : undefined;
  const after = typeof asked.after === "string" ? asked.after : undefined;
  const seen = await getProgressNames({ about, after, company, state, trainingId });

  if (seen.status !== "ready") {
    notFound();
  }

  const { next, people, title, today } = seen.data;

  const names = {
    done: t({
      description: "Where somebody is in something they were given: they finished it.",
      message: "Done",
    }),
    notYet: t({
      description: "Where somebody is in something they were given: they haven't begun it.",
      message: "Not yet",
    }),
    started: t({
      description: "Where somebody is in something they were given: they began it.",
      message: "Started",
    }),
  };

  return (
    <PlaceChildPage
      back={{ href: getTrainingPath(company, trainingId), label: title }}
      title={
        about
          ? t({
              description: "Title over who read what changed in a course.",
              message: "Who knows what changed",
            })
          : t("People")
      }
    >
      <PageTabs label={t("People")}>
        <PageTab current={!state} href={getProgressPath({ about, company, trainingId })}>
          {t({ description: "A tab: everybody who has a course.", message: "Everyone" })}
        </PageTab>
        {WORK_STATES.filter((item) => !about || item !== "started").map((item) => (
          <PageTab
            current={item === state}
            href={getProgressPath({ about, company, state: item, trainingId })}
            key={item}
          >
            {names[item]}
          </PageTab>
        ))}
      </PageTabs>
      {people.length > 0 ? (
        <ProgressNames company={company} people={people} today={today} />
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nobody here")}</p>
      )}
      {next && (
        <LearnLink
          className={buttonVariants({ className: "w-fit", variant: "outline" })}
          href={getProgressPath({ about, after: next, company, state, trainingId })}
        >
          {t({ description: "[navigation-action] Goes to a list's next page.", message: "Next" })}
        </LearnLink>
      )}
    </PlaceChildPage>
  );
}

export default function NamesPage(props: Props) {
  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton>
          <RowsSkeleton lead />
        </PlaceChildPageSkeleton>
      }
    >
      <Names {...props} />
    </Suspense>
  );
}
