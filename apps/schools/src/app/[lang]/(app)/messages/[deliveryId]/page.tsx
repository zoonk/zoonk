import { SignInGate } from "@/components/app/sign-in-gate";
import { OwnMessage, Talk } from "@/components/messages/talk";
import { TalkList } from "@/components/messages/talk-list";
import { getTalkPath } from "@/lib/family-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getOwnMessage, getTalks, getThread } from "@zoonk/core/schools/messages/get-messages";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted, getFormatter } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/messages/[deliveryId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

/** The other talks, beside this one where there's room for both. */
async function OtherTalks({ currentId }: { currentId: string }) {
  const [talks, mine] = await Promise.all([getTalks(), getMySchools()]);

  return talks.status === "ready" && talks.data.length > 1 ? (
    <aside className="hidden w-80 shrink-0 border-e pe-6 xl:block">
      <TalkList currentId={currentId} schools={mine?.schools ?? []} talks={talks.data} />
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

async function OpenTalk({ params }: Pick<Props, "params">) {
  const [t, format, { deliveryId }] = await Promise.all([getExtracted(), getFormatter(), params]);

  if (!isUuid(deliveryId)) {
    notFound();
  }

  const [answer, mine] = await Promise.all([getThread({ deliveryId }), getMySchools()]);

  if (answer.status === "signedOut") {
    return <SignInGate next={getTalkPath(deliveryId)} />;
  }

  const { canWrite, children, className, messages, other, schoolId, timeZone } =
    readyOrMissing(answer);

  const school = mine?.schools.find(({ id }) => id === schoolId);
  const asked = messages.find(({ isMine, kind }) => !isMine && ASKS.has(kind));
  const question = asked && (await getOwnMessage({ deliveryId: asked.deliveryId }));
  const message = question?.status === "ready" ? question.data : null;
  const hasOwnField = asked !== undefined && !ONLY_READ.has(asked.kind);

  return (
    <PlaceChildPage
      back={{ href: "/messages", label: t("Messages") }}
      className="flex-1 gap-8"
      subtitle={[format.list(children.map(({ name }) => name)), className]
        .filter(Boolean)
        .join(", ")}
      title={other?.name ?? school?.name ?? ""}
    >
      <div className="flex min-h-0 flex-1 gap-8">
        <Suspense fallback={null}>
          <OtherTalks currentId={deliveryId} />
        </Suspense>
        <div className="flex max-w-2xl min-w-0 flex-1 flex-col gap-8">
          {message && <OwnMessage key={message.id} message={message} />}
          <Talk
            // A question has its own place to write, under its answers.
            canWrite={canWrite && !hasOwnField}
            id={deliveryId}
            messages={messages.filter(({ id }) => id !== asked?.id)}
            other={other?.name.split(" ")[0] ?? ""}
            timeZone={timeZone}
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
