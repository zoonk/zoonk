"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { AttendanceScreen } from "./attendance-screen";

export function AttendanceClient({
  back,
  roll,
}: {
  back: { href: "/today" | `/classes/${string}`; label: string };
  roll: Roll;
}) {
  const router = useRouter();
  return <AttendanceScreen back={back} onDone={() => router.push(back.href)} roll={roll} />;
}
