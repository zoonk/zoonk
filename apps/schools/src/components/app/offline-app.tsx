"use client";

import { getDays, pickToday } from "@/lib/school-clock";
import { readKeptDay } from "@/offline/kept-day";
import { findOpenRoom, readOpenTest, readReadyRoom, sendWaitingRooms } from "@/offline/phone-rooms";
import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { loadWaitingRolls, sendWaitingRolls } from "@/offline/waiting-rolls";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { type KeptDay } from "@zoonk/core/schools/day/get-kept-day";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { CloudOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { AttendanceScreen } from "../attendance/attendance-screen";
import { WhichIsRight } from "../attendance/which-is-right";
import { RoomScreen } from "../room/room-screen";
import { TeacherDay } from "../today/teacher-day";

const LOOK_MS = 10_000;
const ATTENDANCE = /\/classes\/(?<classId>[^/]+)\/attendance$/u;

const ASKING = /\/classes\/(?<classId>[^/]+)\/ask$/u;

/** Only this app's own pages: what's in the address could name any site. */
function readTo(): URL {
  const to = new URLSearchParams(globalThis.location.search).get("to") ?? "/today";
  const url = new URL(to, globalThis.location.origin);
  return url.origin === globalThis.location.origin ? url : new URL("/today", url.origin);
}

/** Today's attendance of the class in the address, if this phone has it. */
function findRoll({ kept, now, url }: { kept: KeptDay; now: number; url: URL }): Roll | null {
  const askedId = ATTENDANCE.exec(url.pathname)?.groups?.classId;
  const askedDay = url.searchParams.get("day");
  const askedSlot = Number(url.searchParams.get("slot"));

  return (
    pickToday({ from: kept.rolls, now, schools: kept.today.schools }).find(
      ({ classId, day, slot }) =>
        classId === askedId &&
        (!askedDay || day === askedDay) &&
        (!askedSlot || slot?.slot === askedSlot),
    ) ?? null
  );
}

/** What's ready to ask the class in the address, today by its school's clock, or the test it was answering. */
async function findRoom({
  kept: { personIds, today },
  now,
  url,
}: {
  kept: KeptDay;
  now: number;
  url: URL;
}): Promise<RoomToAsk | null> {
  const classId = ASKING.exec(url.pathname)?.groups?.classId;
  const testId = url.searchParams.get("test");

  if (classId && testId) {
    return readOpenTest({ now, personIds, testId });
  }

  const meeting = today.meetings.find((one) => one.classId === classId);
  const days = getDays({ now, schools: today.schools });
  const day = days.get(meeting?.schoolId ?? today.schools[0]?.id ?? "");
  const classSubjectId = url.searchParams.get("subject");

  return classId && day ? readReadyRoom({ classId, classSubjectId, personIds, today: day }) : null;
}

/**
 * Goes back to the real page the moment there's a signal, with what waited already on its way. In the middle of a
 * class it stays, since what they tapped is only here. That goes to the school from here too.
 */
function useReturnOnline(isBusy: () => boolean) {
  const look = useEffectEvent(async () => {
    if (isBusy()) {
      return;
    }

    const { ok } = await fetch("/api/release", { cache: "no-store" }).catch(() => ({ ok: false }));

    if (ok) {
      await Promise.all([sendWaitingRolls(), sendWaitingRooms()]);
      globalThis.location.replace(readTo());
    }
  });

  useEffect(() => {
    const onReturn = () => void look();
    const timer = setInterval(onReturn, LOOK_MS);
    globalThis.addEventListener("online", onReturn);

    return () => {
      clearInterval(timer);
      globalThis.removeEventListener("online", onReturn);
    };
  }, []);
}

function OfflineDay({ day }: { day: KeptDay | null }) {
  const t = useExtracted();
  const { waiting } = usePhoneRolls();

  return (
    <PlaceRootPage
      account={null}
      identity={<SiteLogo className="ms-1 size-7" />}
      title={t("Today")}
    >
      {waiting.length === 0 && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CloudOffIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("No internet")}
        </p>
      )}
      {day && <TeacherDay isKept today={day.today} />}
    </PlaceRootPage>
  );
}

/** Today and its attendance, from this phone alone. */
export function OfflineApp() {
  const t = useExtracted();
  const [day, setDay] = useState<KeptDay | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  const [room, setRoom] = useState<RoomToAsk | null>(null);
  const [isRead, setIsRead] = useState(false);

  useReturnOnline(
    () =>
      roll !== null || (room !== null && findOpenRoom({ now: Date.now(), opened: room }) !== null),
  );

  useEffect(() => {
    const read = async () => {
      const kept = await readKeptDay();
      await loadWaitingRolls(kept?.personIds ?? []);

      if (kept) {
        const now = Date.now();
        const url = readTo();
        setDay({ ...kept, today: { ...kept.today, asOf: new Date(now).toISOString() } });
        setRoll(findRoll({ kept, now, url }));
        setRoom(await findRoom({ kept, now, url }));
      }

      setIsRead(true);
    };

    void read();
  }, []);

  if (room) {
    return <RoomScreen isKept room={room} />;
  }

  return (
    <LearnShell>
      <LearnShellContent>
        <LearnShellMain>
          {isRead &&
            (roll ? (
              <AttendanceScreen
                back={{ href: "/today", label: t("Today") }}
                isKept
                onDone={() => {
                  setRoll(null);
                  globalThis.history.replaceState(null, "", "?to=/today");
                }}
                roll={roll}
              />
            ) : (
              <OfflineDay day={day} />
            ))}
        </LearnShellMain>
      </LearnShellContent>
      <WhichIsRight />
    </LearnShell>
  );
}
