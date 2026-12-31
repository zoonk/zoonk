"use client";
import { type CallHistory } from "@zoonk/core/language/conversations/call-page-contract";
import { Button } from "@zoonk/ui/components/button";
import { CheckCircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { Page, PageTitle } from "../../_components/page";
import { useCountOf } from "../../_utils/count-of";
import { useFormatMomentDate } from "../../_utils/iso-date";
import { LearnPageBar } from "../../shell/learn-bar";
import { useBandRange } from "../conversation/use-band-range";

function Score({ item }: { item: CallHistory["items"][number] }) {
  const range = useBandRange();
  const count = useCountOf();
  const { bandHigh, bandLow } = item;

  if (bandHigh !== null && bandLow !== null) {
    return range({ bandHigh, bandLow });
  }

  if (item.rated && item.atLevel !== null) {
    return (
      <span>
        {item.level} {count(item.atLevel, item.rated)}
      </span>
    );
  }

  return null;
}

export function YourCallsScreen({
  backHref,
  history,
  more,
  resultHref,
}: {
  backHref: string;
  history: CallHistory;
  more: (cursor: string) => Promise<CallHistory | null>;
  resultHref: (id: string) => string;
}) {
  const t = useExtracted();

  const [older, setOlder] = useState<CallHistory | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const cursor = older ? older.nextCursor : history.nextCursor;

  const next = async () => {
    if (!cursor) {
      return;
    }

    setState("loading");
    const result = await more(cursor).catch(() => null);

    if (result) {
      setOlder({
        items: [...(older?.items ?? []), ...result.items],
        nextCursor: result.nextCursor,
      });
    }

    setState(result ? "idle" : "failed");
  };

  return (
    <article className="flex min-w-0 flex-col">
      <LearnPageBar back={{ href: backHref, label: t("Speaking") }} title={t("Your calls")} />
      <Page>
        <PageTitle>{t("Your calls")}</PageTitle>
        <ListGroup>
          {[...history.items, ...(older?.items ?? [])].map((item) => (
            <PastCall
              key={item.conversationId}
              href={resultHref(item.conversationId)}
              item={item}
            />
          ))}
        </ListGroup>
        {cursor && (
          <Button
            busy={state === "loading"}
            className="self-start"
            size="sm"
            variant="outline"
            onClick={() => void next()}
          >
            {state === "failed" ? t("Try again") : t("Show more")}
          </Button>
        )}
      </Page>
    </article>
  );
}

function PastCall({ item, href }: { item: CallHistory["items"][number]; href: string }) {
  const date = useFormatMomentDate();

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <CheckCircleIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{item.title}</ListRowTitle>
          <ListRowDescription>
            {item.character}
            <span aria-hidden="true">{" · "}</span>
            <time dateTime={item.endedAt}>{date(item.endedAt)}</time>
          </ListRowDescription>
        </ListRowContent>
        <ListRowTrailing>
          <Score item={item} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowLink>
  );
}
