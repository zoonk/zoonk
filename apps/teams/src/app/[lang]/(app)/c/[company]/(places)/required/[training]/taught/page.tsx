import { RecordTaught } from "@/components/required/record-taught";
import { toIsoDay } from "@/lib/days";
import { getRequirementPath } from "@/lib/required-paths";
import { getRequirement } from "@/lib/required-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]/taught">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Beside a training that a person has to teach, never a screen.",
    message: "Taught in person",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Taught({ params }: Pick<Props, "params">) {
  const [title, { company, training }] = await Promise.all([getTitle(), params]);
  const required = await getRequirement(company, training);

  return (
    <PlaceChildPage
      back={{ href: getRequirementPath(company, training), label: required.title }}
      className="gap-9"
      title={title}
    >
      <RecordTaught
        company={company}
        people={required.missing
          .filter(({ excused }) => !excused)
          .map(({ id, name }) => ({ id, name }))}
        today={toIsoDay(required.today)}
        trainingId={training}
      />
    </PlaceChildPage>
  );
}

export default function TaughtPage({ params }: Props) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Taught params={params} />
    </Suspense>
  );
}
