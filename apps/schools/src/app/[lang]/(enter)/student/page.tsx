import { NumbersSkeleton } from "@/components/enter/numbers-skeleton";
import { StudentSignIn } from "@/components/enter/student-sign-in";
import { getDeviceClasses } from "@/lib/device-classes";
import { getAccount } from "@/lib/signed-in-person";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("I’m a student") };
}

async function Ways() {
  const [account, known] = await Promise.all([getAccount(), getDeviceClasses()]);
  return <StudentSignIn adult={account?.name ?? null} {...known} />;
}

export default function StudentPage() {
  return (
    <Suspense fallback={<NumbersSkeleton />}>
      <Ways />
    </Suspense>
  );
}
