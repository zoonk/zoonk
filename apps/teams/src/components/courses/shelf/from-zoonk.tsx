import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { getGoing, getTrainings } from "@/lib/my-trainings";
import { leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Shelved } from "./courses-page";
import { ZoonkShelves } from "./zoonk-shelves";

export async function FromZoonk({
  company,
  isClosed,
  opensOn,
  params,
  tabs,
}: Shelved & { opensOn: SupportedLocale | null; params: Promise<{ company: string }> }) {
  const [{ leads, role }, trainings, { today }, going] = await Promise.all([
    getMyPlace({ params, place: "courses" }),
    getTrainings(company).then(readyOrMissing),
    getWhoLearnsAlone(company).then(readyOrMissing),
    getGoing(company).then((answer) => (answer.status === "ready" ? answer.data.courses : [])),
  ]);

  // A draft by the same name never stands for the course people have.
  const readyLast = trainings.toSorted(
    (a, b) => Number(a.state === "ready") - Number(b.state === "ready"),
  );

  const goingOf = new Map(going.map((course) => [course.id, course]));

  return (
    <>
      {tabs}
      <ZoonkShelves
        canStart={!isClosed}
        company={company}
        has={Object.fromEntries(
          readyLast.map((training) => [
            training.title,
            { going: goingOf.get(training.id), training },
          ]),
        )}
        mayGive={leadsPeople({ leads, role }) && !isClosed}
        opensOn={opensOn}
        today={today}
      />
    </>
  );
}
