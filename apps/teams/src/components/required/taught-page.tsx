import { FreshVisit } from "@/components/app/fresh-visit";
import { toIsoDay } from "@/lib/days";
import { getGroups } from "@/lib/reads";
import { getRequirement } from "@/lib/required-reads";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { RecordTaught } from "./record-taught";

export async function getTaughtTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Beside a training that a person has to teach, never a screen.",
    message: "Taught in person",
  });
}

/** Who was in the room, for any training a class counts for. It goes back where it was opened from. */
export async function TaughtPage({
  back,
  company,
  trainingId,
}: {
  back: string;
  company: string;
  trainingId: string;
}) {
  const [title, required, groups] = await Promise.all([
    getTaughtTitle(),
    getRequirement(company, trainingId),
    getGroups(company),
  ]);

  if (!required.takesClass) {
    notFound();
  }

  return (
    <PlaceChildPage back={{ href: back, label: required.title }} className="gap-9" title={title}>
      <FreshVisit>
        <RecordTaught
          back={back}
          company={company}
          groups={groups
            .filter(({ people }) => people > 0)
            .map(({ id, name, people }) => ({ id, name, people }))}
          people={required.missing
            .filter(({ excused, id }) => !excused && id !== required.selfId)
            .map(({ id, name }) => ({ id, name }))}
          selfId={required.selfId}
          title={required.title}
          today={toIsoDay(required.today)}
          trainingId={trainingId}
        />
      </FreshVisit>
    </PlaceChildPage>
  );
}
