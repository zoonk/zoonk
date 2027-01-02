import { SignInGate } from "@/components/app/sign-in-gate";
import { AttendanceClient } from "@/components/attendance/attendance-client";
import { AttendanceSkeleton } from "@/components/attendance/attendance-skeleton";
import { getAttendancePath, getClassPath, getRollPath } from "@/lib/school-paths";
import { getRoll } from "@zoonk/core/schools/attendance/get-attendance";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/attendance">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Attendance") };
}

function readOne(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

async function Attendance({ params, searchParams }: Props) {
  const [t, { classId }, query] = await Promise.all([getExtracted(), params, searchParams]);
  const day = readOne(query.day);
  const from = readOne(query.from) === "class" ? "class" : "today";
  const slot = Number(readOne(query.slot)) || undefined;

  if (!isUuid(classId)) {
    notFound();
  }

  const answer = await getRoll({ classId, day, slot });

  if (answer.status === "signedOut") {
    return (
      <SignInGate
        next={day ? getRollPath({ classId, day, from, slot }) : getAttendancePath(classId, from)}
      />
    );
  }

  if (answer.status !== "ready") {
    notFound();
  }

  const { data: roll } = answer;

  return (
    <AttendanceClient
      back={
        from === "today" && roll.day === roll.today
          ? { href: "/today", label: t("Today") }
          : { href: getClassPath(classId), label: roll.className }
      }
      from={from}
      // Another class or lesson starts with none of the last one's taps.
      key={`${classId}:${roll.day}:${roll.slot?.slot}`}
      roll={roll}
    />
  );
}

export default async function AttendancePage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<AttendanceSkeleton back={{ href: "/today", label: t("Today") }} />}>
      <Attendance {...props} />
    </Suspense>
  );
}
