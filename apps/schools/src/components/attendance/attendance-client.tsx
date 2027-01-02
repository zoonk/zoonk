"use client";

import { type RollFrom } from "@/lib/school-paths";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { AttendanceScreen } from "./attendance-screen";

export function AttendanceClient({
  back,
  from,
  roll,
}: {
  back: { href: "/today" | `/classes/${string}`; label: string };
  from: RollFrom;
  roll: Roll;
}) {
  const router = useRouter();

  return (
    <AttendanceScreen back={back} from={from} onDone={() => router.push(back.href)} roll={roll} />
  );
}
