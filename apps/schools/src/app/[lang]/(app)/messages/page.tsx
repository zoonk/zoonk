import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { KindPicture } from "@/components/look/picture";
import { TalkList } from "@/components/messages/talk-list";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@zoonk/ui/components/empty";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CalendarClockIcon, PencilIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

/** Only for whoever writes to families at the school their menu shows. */
async function StaffActions() {
  const mine = await getMySchools();
  const school = mine?.kind === "adult" ? mine.current : null;
  const areas = school ? await getMyAreas({ schoolId: school.id }) : {};

  if (!school?.keepsRecords || areas.messages !== "change") {
    return null;
  }

  const t = await getExtracted();

  const write = t({
    description: "On the page of messages: writes to families.",
    message: "Write",
  });

  return (
    <span className="flex shrink-0 gap-2">
      <LearnLink
        aria-label={t({
          description: "[families] When teachers meet a student's family, one after another.",
          message: "Meetings",
        })}
        className={buttonVariants({ size: "icon-lg", variant: "outline" })}
        href={`/messages/meetings?school=${school.id}`}
      >
        <CalendarClockIcon aria-hidden="true" />
      </LearnLink>
      <LearnLink
        className={buttonVariants({ size: "lg", variant: "outline" })}
        href="/messages/new"
      >
        <PencilIcon aria-hidden="true" data-icon="inline-start" />
        {write}
      </LearnLink>
    </span>
  );
}

async function Talks() {
  const [t, talks, mine] = await Promise.all([getExtracted(), getTalks(), getMySchools()]);

  if (talks.status !== "ready") {
    return <SignInGate next="/messages" />;
  }

  return talks.data.length > 0 ? (
    <TalkList schools={mine?.schools ?? []} talks={talks.data} />
  ) : (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <KindPicture className="size-28" kind="message" size={112} />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("No messages yet")}</h2>
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

export function TalksSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      {[0, 1, 2, 3].map((row) => (
        <div className="flex items-center gap-3" key={row}>
          <Skeleton className="size-12 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-40 rounded-sm" />
            <Skeleton className="h-3.5 w-64 max-w-full rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default async function MessagesPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <StaffActions />
        </Suspense>
      }
      title={t("Messages")}
    >
      <Suspense fallback={<TalksSkeleton />}>
        <Talks />
      </Suspense>
    </SchoolRootPage>
  );
}
