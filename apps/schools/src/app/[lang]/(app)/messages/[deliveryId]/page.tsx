import { SignInGate } from "@/components/app/sign-in-gate";
import { SchoolLine } from "@/components/family/school-line";
import { ThingHead } from "@/components/look/thing-head";
import { OwnMessage, Talk } from "@/components/messages/talk";
import { TalkList } from "@/components/messages/talk-list";
import { TalkMenu } from "@/components/messages/talk-menu";
import { TalkName } from "@/components/messages/talk-name";
import { getChildPath, getTalkPath } from "@/lib/family-paths";
import { mustBeId } from "@/lib/must-be-id";
import { readTeacherIds } from "@/lib/read-teacher-ids";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentPath } from "@/lib/school-paths";
import { getComeBacks } from "@zoonk/core/schools/attention/get-talks";
import { getQuestions } from "@zoonk/core/schools/families/get-family";
import { getOwnMessage, getTalks, getThread } from "@zoonk/core/schools/messages/get-messages";
import { type MySchool, getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/messages/[deliveryId]">;
type Thread = Extract<Awaited<ReturnType<typeof getThread>>, { status: "ready" }>["data"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

/** The other talks, beside this one where there's room for both. */
async function OtherTalks({ openIds }: { openIds: readonly string[] }) {
  const [talks, mine, teacherIds] = await Promise.all([
    getTalks(),
    getMySchools(),
    readTeacherIds(),
  ]);

  return talks.status === "ready" && talks.data.length > 1 ? (
    <aside className="hidden w-80 shrink-0 border-e pe-6 xl:block" data-slot="page-aside">
      <TalkList
        currentId={talks.data.find(({ id }) => openIds.includes(id))?.id}
        schools={mine?.schools ?? []}
        talks={talks.data}
        teacherIds={teacherIds}
      />
    </aside>
  ) : null;
}

/** What asks for an answer, or came from the school itself, is read and answered as on its own link. */
const ASKS = new Set([
  "absence",
  "choice",
  "file",
  "meeting",
  "report",
  "signature",
  "year",
  "yesNo",
]);

/** Shown the same way, with nothing to write back under it. */
const ONLY_READ = new Set(["meeting", "report", "year"]);

/** What somebody at the school may do from a family's words. Nothing for the family itself. */
async function StaffActions({
  schoolId,
  talk: { children, isFamily, other },
}: {
  schoolId: string;
  talk: {
    children: { id: string; name: string }[];
    isFamily: boolean;
    other: { id: string } | null;
  };
}) {
  const [child] = children;

  if (isFamily || !other) {
    return null;
  }

  const [areas, days] = await Promise.all([
    getMyAreas({ schoolId }),
    child ? getComeBacks({ personId: child.id }) : null,
  ]);

  const reminders = days?.status === "ready" && days.data.canChange ? days.data : null;
  const mayReach = areas.contacts === "change";

  return reminders || mayReach ? (
    <TalkMenu
      contactsOf={mayReach ? other.id : null}
      student={(reminders && child) ?? null}
      today={reminders?.today ?? ""}
    />
  ) : null;
}

/** Which child it's about, a press from their page, and which school for somebody who's in several. */
function About({
  school,
  talk: { children, className, isFamily },
}: {
  school: MySchool | undefined;
  talk: { children: { id: string; name: string }[]; className: string | null; isFamily: boolean };
}) {
  return (
    <>
      {children.map(({ id, name }) => (
        <LearnLink
          className="hit-area hover:text-foreground relative underline-offset-4 hover:underline"
          href={isFamily ? getChildPath(id) : getStudentPath(id)}
          key={id}
        >
          {className ? `${name} · ${className}` : name}
        </LearnLink>
      ))}
      {school && <SchoolLine school={school} />}
    </>
  );
}

/** Who it's with, as a family or a teacher would say it, over the child it's about. */
function TalkHead({
  isOneOfMany,
  school,
  talk: { children, className, isFamily, other },
}: {
  /** They're in several schools, so which one is said too. */
  isOneOfMany: boolean;
  school: MySchool | undefined;
  talk: Pick<Thread, "children" | "className" | "isFamily" | "other">;
}) {
  const line = (
    <About school={isOneOfMany ? school : undefined} talk={{ children, className, isFamily }} />
  );

  return other ? (
    <ThingHead
      art={<PersonFace isNamed person={other} size="100cqw" />}
      line={line}
      title={
        <TalkName
          // Whoever works at the school is no relation, and the line under the name says which child.
          aboutChildren={other.relation ? children.map(({ name }) => name) : []}
          name={other.name}
          relation={other.relation}
        />
      }
    />
  ) : (
    <ThingHead
      art={
        <CompanyMark
          className="size-full"
          color={school?.color}
          logo={school?.crestUrl}
          name={school?.name ?? ""}
        />
      }
      line={line}
      title={school?.name ?? ""}
    />
  );
}

async function OpenTalk({ params }: Pick<Props, "params">) {
  const [t, { deliveryId }] = await Promise.all([getExtracted(), params]);

  mustBeId(deliveryId);

  const [answer, mine] = await Promise.all([getThread({ deliveryId }), getMySchools()]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getTalkPath(deliveryId)} />;
  }

  const { canWrite, children, className, isFamily, messages, other, schoolId, timeZone } =
    readyOrMissing(answer);

  const school = mine?.schools.find(({ id }) => id === schoolId);

  // One at a time: the one that was opened. Any other waits in its place, with its own way here.
  const asked = messages.find(
    (said) => said.deliveryId === deliveryId && !said.isMine && ASKS.has(said.kind),
  );

  const [question, questions] = await Promise.all([
    asked && getOwnMessage({ deliveryId }),
    isFamily ? getQuestions() : null,
  ]);

  const message = question?.status === "ready" ? question.data : null;
  const hasOwnField = asked !== undefined && !ONLY_READ.has(asked.kind);
  const waiting = questions?.status === "ready" ? questions.data : [];

  const next = waiting.find(
    (one) =>
      one.deliveryId !== deliveryId && messages.some((said) => said.deliveryId === one.deliveryId),
  );

  return (
    <PlaceChildPage
      actions={<StaffActions schoolId={schoolId} talk={{ children, isFamily, other }} />}
      back={{ href: "/messages", label: t("Messages") }}
      className="flex-1 gap-8"
      header={
        <TalkHead
          isOneOfMany={mine !== null && mine.schools.length > 1}
          school={school}
          talk={{ children, className, isFamily, other }}
        />
      }
    >
      <div className="flex min-h-0 flex-1 gap-8">
        <Suspense fallback={null}>
          <OtherTalks openIds={messages.map((said) => said.deliveryId)} />
        </Suspense>
        <div className="flex max-w-2xl min-w-0 flex-1 flex-col gap-8">
          {message && (
            <OwnMessage
              key={message.id}
              message={message}
              nextHref={next && getTalkPath(next.deliveryId)}
            />
          )}
          <Talk
            // A question has its own place to write, under its answers.
            canWrite={canWrite && !hasOwnField}
            id={deliveryId}
            isFamily={isFamily}
            messages={messages.filter(({ id }) => id !== asked?.id)}
            other={other?.name.split(" ")[0] ?? ""}
            timeZone={timeZone}
            waiting={waiting}
          />
        </div>
      </div>
    </PlaceChildPage>
  );
}

export default async function TalkPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/messages", label: t("Messages") }} title={<PendingTitle />}>
          <div aria-hidden="true" className="flex max-w-2xl flex-col gap-5">
            <Skeleton className="h-12 w-3/5 rounded-2xl" />
            <Skeleton className="h-16 w-3/5 self-end rounded-2xl" />
          </div>
        </PlaceChildPage>
      }
    >
      <OpenTalk params={params} />
    </Suspense>
  );
}
