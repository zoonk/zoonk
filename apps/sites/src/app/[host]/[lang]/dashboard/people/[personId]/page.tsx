import { DashboardChildPage, PendingTitle } from "@/components/dashboard/dashboard-page";
import { PersonFacts } from "@/components/dashboard/person-facts";
import { PersonFinishedList } from "@/components/dashboard/person-finished";
import { PersonLearningList } from "@/components/dashboard/person-learning";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getBrandPerson } from "@zoonk/core/brands/people/get-brand-person";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { MailIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/people/[personId]">;

async function Person({ params }: Pick<Props, "params">) {
  const { personId } = await params;

  const [t, { person }] = await Promise.all([
    getExtracted(),
    getBrandPerson({ personId }).then(readyOrMissing),
  ]);

  return (
    <DashboardChildPage
      actions={
        <a
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={`mailto:${person.email}`}
        >
          <MailIcon aria-hidden="true" data-icon="inline-start" />
          {t("Email")}
        </a>
      }
      back={{ href: "/dashboard/people", label: t("People") }}
      measure="column"
      title={
        <span className="flex items-center gap-3">
          <PersonAvatar className="size-9" person={person} size="default" />
          <span className="min-w-0">{person.name}</span>
        </span>
      }
    >
      <PersonFacts person={person} />
      <PersonLearningList learning={person.learning} />
      <PersonFinishedList finished={person.finished} />
    </DashboardChildPage>
  );
}

async function PersonSkeleton() {
  const t = await getExtracted();

  return (
    <DashboardChildPage
      back={{ href: "/dashboard/people", label: t("People") }}
      measure="column"
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </DashboardChildPage>
  );
}

export default function PersonPage({ params }: Props) {
  return (
    <Suspense fallback={<PersonSkeleton />}>
      <Person params={params} />
    </Suspense>
  );
}
