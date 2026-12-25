import { HelpForm } from "@/components/app/help-form";
import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getZoonkUrl } from "@/components/site/site-links";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { FeedbackFormSkeleton } from "@zoonk/learn/feedback/feedback-form";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

async function getTitle(): Promise<string> {
  const t = await getExtracted();
  return t({ description: "[support] The help area for contacting Zoonk.", message: "Help" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

/** For whoever has an account. A child asks an adult at school, and a family asks the school. */
async function Help() {
  const [person, current, accountUrl] = await Promise.all([
    getSignedInPerson(),
    getCurrentSchool(),
    getZoonkUrl("/settings/privacy"),
  ]);

  if (!person) {
    return <SignInGate next="/help" />;
  }

  return person.kind === "adult" ? (
    <HelpForm accountUrl={accountUrl} email={person.email} schoolId={current?.school.id ?? null} />
  ) : (
    notFound()
  );
}

export default async function HelpPage() {
  return (
    <SchoolRootPage measure="column" title={await getTitle()}>
      <Suspense fallback={<FeedbackFormSkeleton topics />}>
        <Help />
      </Suspense>
    </SchoolRootPage>
  );
}
