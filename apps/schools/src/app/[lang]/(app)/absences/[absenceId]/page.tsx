import { ChildAway } from "@/components/absences/child-away";
import { ClosedCase } from "@/components/absences/closed-case";
import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { getAbsencePath } from "@/lib/absence-paths";
import { readCase } from "@/lib/read-case";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/absences/[absenceId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "Children who are away without a reason.", message: "Away" }) };
}

async function Case({ params, searchParams }: Props) {
  const [{ absenceId }, { school }] = await Promise.all([params, searchParams]);
  const found = await readCase({ absenceId, school });

  if (found.status === "signedOut") {
    return <SignInGate next={getAbsencePath({ absenceId, schoolId: String(school) })} />;
  }

  return found.absence ? (
    <ChildAway
      absence={found.absence}
      key={found.absence.absenceId}
      schoolId={found.schoolId}
      seen={found.seen}
    />
  ) : (
    <ClosedCase />
  );
}

export default function ChildAwayPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <Case params={params} searchParams={searchParams} />
    </Suspense>
  );
}
