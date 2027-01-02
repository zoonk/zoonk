import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassCircle } from "@/components/look/class-circle";
import { KindPicture } from "@/components/look/picture";
import { ThingHead } from "@/components/look/thing-head";
import { AudienceName } from "@/components/messages/audience-name";
import { MessagePending } from "@/components/messages/message-pending";
import { SentMessage } from "@/components/messages/sent-message";
import { getSentMessagePath } from "@/lib/family-paths";
import { mustBeId } from "@/lib/must-be-id";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSentMessage } from "@zoonk/core/schools/messages/get-messages";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/messages/sent/[deliveryId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Messages") };
}

async function Sent({ params }: Pick<Props, "params">) {
  const [t, { deliveryId }] = await Promise.all([getExtracted(), params]);

  mustBeId(deliveryId);

  const answer = await getSentMessage({ deliveryId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getSentMessagePath(deliveryId)} />;
  }

  const message = readyOrMissing(answer);

  return (
    <PlaceChildPage
      back={{ href: "/messages", label: t("Messages") }}
      header={
        <ThingHead
          art={
            message.audience?.className ? (
              <ClassCircle isNamed name={message.audience.className} size="100%" />
            ) : (
              <KindPicture className="size-full" kind="message" />
            )
          }
          title={message.audience ? <AudienceName audience={message.audience} /> : t("Message")}
        />
      }
    >
      <SentMessage message={message} />
    </PlaceChildPage>
  );
}

export default function SentPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <MessagePending>
          <Skeleton aria-hidden="true" className="h-28 rounded-2xl" />
        </MessagePending>
      }
    >
      <Sent params={params} />
    </Suspense>
  );
}
