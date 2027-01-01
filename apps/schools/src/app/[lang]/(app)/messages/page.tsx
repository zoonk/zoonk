import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { TalkList } from "@/components/messages/talk-list";
import { WRITE_PATH, getWritePath } from "@/lib/family-paths";
import { readTeacherIds } from "@/lib/read-teacher-ids";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CalendarClockIcon, PencilIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

async function WriteLink({ href }: { href: string }) {
  const t = await getExtracted();

  return (
    <LearnLink className={buttonVariants({ size: "lg", variant: "outline" })} href={href}>
      <PencilIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description:
          "On the page of messages: writes to families, and for a family, to somebody at school.",
        message: "Write",
      })}
    </LearnLink>
  );
}

/** About one of their children, asked first where there are several. Nothing for somebody with none. */
async function FamilyActions() {
  const children = await getChildren();
  const [first, ...others] = children.status === "ready" ? children.data : [];
  return first && <WriteLink href={others.length > 0 ? WRITE_PATH : getWritePath(first.id)} />;
}

/** Whoever writes to families at the school their menu shows, and anybody else about a child of theirs. */
async function Actions() {
  const mine = await getMySchools();
  const school = mine?.kind === "adult" ? mine.current : null;
  const areas = school ? await getMyAreas({ schoolId: school.id }) : {};

  if (!school?.keepsRecords || areas.messages !== "change") {
    return <FamilyActions />;
  }

  const t = await getExtracted();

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
      <WriteLink href="/messages/new" />
    </span>
  );
}

async function Talks() {
  const [t, talks, mine, teacherIds] = await Promise.all([
    getExtracted(),
    getTalks(),
    getMySchools(),
    readTeacherIds(),
  ]);

  if (talks.status !== "ready") {
    return <SignInGate next="/messages" />;
  }

  return talks.data.length > 0 ? (
    <TalkList schools={mine?.schools ?? []} talks={talks.data} teacherIds={teacherIds} />
  ) : (
    <CoverShelf>
      <SchoolCover
        ground="unwritten"
        picture={getKindPicture("message")}
        title={t("No messages yet")}
      />
    </CoverShelf>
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
          <Actions />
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
