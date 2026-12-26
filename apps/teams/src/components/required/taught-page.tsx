import { FreshVisit } from "@/components/app/fresh-visit";
import { getCompanyPath } from "@/lib/company-paths";
import { getGroups } from "@/lib/reads";
import { missing } from "@/lib/ready-or-missing";
import { getRequirement } from "@/lib/required-reads";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { RecordTaught } from "./record-taught";

export async function getTaughtTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Beside a training that a person has to teach, never a screen.",
    message: "Taught in person",
  });
}

type Props = {
  params: Promise<{ company: string; training: string }>;
  /** The page of the course it was opened from. */
  place: "courses" | "required";
  /** `by`: a day. Whoever has it by then comes ticked. */
  searchParams: Promise<Record<string, string[] | string | undefined>>;
};

async function Taught({ params, place, searchParams }: Props) {
  const [{ company, training: trainingId }, { by }] = await Promise.all([params, searchParams]);
  const back = getCompanyPath(company, `/${place}/${trainingId}`);

  const [title, required, groups] = await Promise.all([
    getTaughtTitle(),
    getRequirement(company, trainingId),
    getGroups(company),
  ]);

  if (!required.takesClass) {
    return missing();
  }

  const toTake = required.missing.filter(({ excused, id }) => !excused && id !== required.selfId);

  return (
    <PlaceChildPage back={{ href: back, label: required.title }} title={title}>
      <FreshVisit>
        <RecordTaught
          asked={required.lawGiving?.asked ?? []}
          back={back}
          classFields={required.classFields}
          company={company}
          groups={groups
            .filter(({ people }) => people > 0)
            .map(({ id, name, people }) => ({ id, name, people }))}
          lawGroups={required.lawGiving?.groups ?? []}
          due={toTake.flatMap(({ dueOn, id }) =>
            dueOn && typeof by === "string" && dueOn <= by ? [id] : [],
          )}
          people={toTake.map(({ id, name }) => ({ id, name }))}
          saidGroups={required.saidGroups}
          selfId={required.selfId}
          title={required.title}
          today={toIsoDay(required.today)}
          trainingId={trainingId}
        />
      </FreshVisit>
    </PlaceChildPage>
  );
}

export async function TaughtPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton title={await getTaughtTitle()} />}>
      <Taught {...props} />
    </Suspense>
  );
}
