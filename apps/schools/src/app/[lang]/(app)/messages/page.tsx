import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { NewMessageMenu } from "@/components/messages/new-message-menu";
import { TalkList } from "@/components/messages/talk-list";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@zoonk/ui/components/empty";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { MessageCircleIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

/** Only for whoever writes to families at the school their menu shows. */
async function NewMessage() {
  const mine = await getMySchools();
  const school = mine?.kind === "adult" ? mine.current : null;
  const areas = school ? await getMyAreas({ schoolId: school.id }) : {};

  if (!school?.keepsRecords || areas.messages !== "change") {
    return null;
  }

  const classes = await getClasses({ schoolId: school.id });

  return (
    <NewMessageMenu
      classes={
        classes.status === "ready" ? classes.data.classes.map(({ id, name }) => ({ id, name })) : []
      }
      hasWholeSchool={areas.contacts === "change"}
      schoolId={school.id}
    />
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
        <EmptyMedia variant="icon">
          <MessageCircleIcon aria-hidden="true" />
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
          <Skeleton className="size-10 rounded-full" />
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
          <NewMessage />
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
