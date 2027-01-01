import { SignInGate } from "@/components/app/sign-in-gate";
import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { Meetings } from "@/components/messages/meetings";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getTeachingAhead } from "@zoonk/core/schools/teaching/teaching-ahead";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/messages/meetings">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Meetings") };
}

/** When most schools are over, for whoever has no hours yet. */
const USUAL_END = 15;
const NOON = 12;
/** Later than this there'd be no evening left to offer. */
const LATEST_START = 18;

/** The hour a teacher's last class of any day is over by. One whose classes end in the morning stays like the rest. */
function findHourAfterSchool(ends: readonly string[]): number {
  const [hour = 0, minute = 0] = (ends.toSorted().at(-1) ?? "").split(":").map(Number);
  const free = minute > 0 ? hour + 1 : hour;
  return free >= NOON && free <= LATEST_START ? free : USUAL_END;
}

async function MyMeetings({ searchParams }: Pick<Props, "searchParams">) {
  await connection();
  const [{ school: asked }, mine] = await Promise.all([searchParams, getMySchools()]);
  const current = await getCurrentSchool();
  const school = mine?.schools.find(({ id }) => id === asked) ?? current?.school;

  if (!school) {
    return <SignInGate next="/messages" />;
  }

  const [answer, classes, ahead] = await Promise.all([
    getMyMeetings(),
    getClasses({ schoolId: school.id }),
    getTeachingAhead(),
  ]);

  const ends =
    ahead.status === "ready"
      ? ahead.data.tracks.flatMap(({ times }) => times.flatMap((time) => time.ends ?? []))
      : [];

  const { id: schoolId, timeZone } = school;
  const today = getIsoDay({ now: new Date(), timeZone });

  return (
    <Meetings
      classes={
        classes.status === "ready" ? classes.data.classes.map(({ id, name }) => ({ id, name })) : []
      }
      firstHour={findHourAfterSchool(ends)}
      times={readyOrMissing(answer).filter((time) => time.schoolId === schoolId)}
      timeZone={timeZone}
      tomorrow={addIsoDays({ day: today, days: 1 })}
    />
  );
}

export default async function MeetingsPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/messages", label: t("Messages") }}
      className="gap-8"
      header={
        <ThingHead
          art={<KindPicture className="size-full" kind="plan" />}
          title={t({
            description: "Asks a teacher which hours they can talk with families in.",
            message: "When can you meet families?",
          })}
        />
      }
    >
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-11 w-36 rounded-lg" />}>
        <MyMeetings searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
