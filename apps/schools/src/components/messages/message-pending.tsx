import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getExtracted } from "next-intl/server";

/** A page of one message, while it's read: `children` stand where its words will. */
export async function MessagePending({ children }: { children: React.ReactNode }) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/messages", label: t("Messages") }}
      measure="column"
      title={<PendingTitle />}
    >
      {children}
    </PlaceChildPage>
  );
}
