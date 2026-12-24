import { SignInGate } from "@/components/app/sign-in-gate";
import { readTalk } from "@/components/safety/read-talk";
import { Talk } from "@/components/safety/talk";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Need to talk?") };
}

async function OwnTalk() {
  const [me, mine] = await Promise.all([getMyName(), getMySchools()]);

  if (!mine) {
    return <SignInGate isStudents next="/talk" />;
  }

  const talk = me?.isStudent && (await readTalk(me.personId));
  return talk ? <Talk first={talk} /> : notFound();
}

export default async function TalkPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      measure="column"
      title={t({
        description:
          "Where a student asks for a person at school to talk to, with no reason asked.",
        message: "Need to talk?",
      })}
    >
      <Suspense fallback={<Skeleton className="h-64 rounded-3xl" />}>
        <OwnTalk />
      </Suspense>
    </PlaceChildPage>
  );
}
