"use client";

import { readKeptDay } from "@/offline/kept-day";
import { readReadyRoom, sendWaitingRooms } from "@/offline/phone-rooms";
import { usePhoneRolls } from "@/offline/use-phone-rolls";
import { loadWaitingRolls, sendWaitingRolls } from "@/offline/waiting-rolls";
import { type KeptDay } from "@zoonk/core/schools/day/get-kept-day";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { PlaceRootPage } from "@zoonk/learn/shell/place-page";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { CloudOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { AttendanceScreen } from "../attendance/attendance-screen";
import { WhichIsRight } from "../attendance/which-is-right";
import { RoomScreen } from "../room/room-screen";
import { TeacherDay } from "../today/teacher-day";

const LOOK_MS = 10_000;
const ATTENDANCE = /\/classes\/(?<classId>[^/]+)\/attendance$/u;

const ASKING = /\/classes\/(?<classId>[^/]+)\/ask$/u;

type Asked = { classId: string; slot: number | null };

/** Only this app's own pages: what's in the address could name any site. */
function readTo(): URL {
  const to = new URLSearchParams(globalThis.location.search).get("to") ?? "/today";
  const url = new URL(to, globalThis.location.origin);
  return url.origin === globalThis.location.origin ? url : new URL("/today", url.origin);
}

function readAsked(url: URL): Asked | null {
  const classId = ATTENDANCE.exec(url.pathname)?.groups?.classId;
  const slot = Number(url.searchParams.get("slot"));
  return classId ? { classId, slot: slot || null } : null;
}

/** Goes back to the real page the moment there's a signal, with what waited already on its way. */
function useReturnOnline() {
  useEffect(() => {
    const look = async () => {
      const { ok } = await fetch("/api/release", { cache: "no-store" }).catch(() => ({
        ok: false,
      }));

      if (ok) {
        await Promise.all([sendWaitingRolls(), sendWaitingRooms()]);
        globalThis.location.replace(readTo());
      }
    };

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
  const [asked, setAsked] = useState<Asked | null>(null);
  const [room, setRoom] = useState<RoomToAsk | null>(null);
  const [isRead, setIsRead] = useState(false);

  useReturnOnline();

  useEffect(() => {
    const read = async () => {
      const kept = await readKeptDay();
      await loadWaitingRolls(kept?.personIds ?? []);
      setDay(kept);
      setAsked(readAsked(readTo()));

      const askingId = ASKING.exec(readTo().pathname)?.groups?.classId;

      if (askingId) {
        setRoom(await readReadyRoom({ classId: askingId, personIds: kept?.personIds ?? [] }));
      }

      setIsRead(true);
    };

    void read();
  }, []);

  const roll =
    asked &&
    day?.rolls.find(
      ({ classId, slot }) =>
        classId === asked.classId && (asked.slot === null || slot?.slot === asked.slot),
    );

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
                  setAsked(null);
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
