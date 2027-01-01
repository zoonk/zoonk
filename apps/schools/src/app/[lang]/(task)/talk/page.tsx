import { SignInGate } from "@/components/app/sign-in-gate";
import { readTalk } from "@/components/safety/read-talk";
import { Talk } from "@/components/safety/talk";
import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { StepFrame } from "@zoonk/ui/components/step-frame";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The title of the page where a student asks for an adult at school.",
      message: "Talk to somebody",
    }),
  };
}

async function OwnTalk() {
  const [me, mine] = await Promise.all([getMyName(), getMySchools()]);

  if (!mine) {
    return <SignInGate isStudents next="/talk" />;
  }

  const talk = me?.isStudent ? await readTalk(me.personId) : null;
  return me && talk ? <Talk first={talk} student={me} /> : notFound();
}

export default function TalkPage() {
  return (
    <Suspense
      fallback={
        <StepFrame aria-hidden="true">
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
        </StepFrame>
      }
    >
      <OwnTalk />
    </Suspense>
  );
}
