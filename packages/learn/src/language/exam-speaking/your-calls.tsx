"use client";
import { type CallHistory } from "@zoonk/core/language/conversations/call-page-contract";
import { Button } from "@zoonk/ui/components/button";
import { CheckCircleIcon, StarIcon } from "lucide-react";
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
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { useCountOf } from "../../_utils/count-of";
import { useFormatMomentDate } from "../../_utils/iso-date";
import { useBandRange } from "../conversation/speaking-mock-result";

export type HistoryProps = {
  history: CallHistory;
  more: (cursor: string) => Promise<CallHistory | null>;
  resultHref: (id: string) => string;
};

const STARS = [1, 2, 3];

function Score({ item }: { item: CallHistory["items"][number] }) {
  const range = useBandRange();
  const count = useCountOf();
  const t = useExtracted();
  const { bandHigh, bandLow, stars } = item;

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

  if (stars === null) {
    return null;
  }

  return (
    <>
      <span className="sr-only">{count(item.met, item.goals)}</span>
      <span aria-hidden="true" className="tabular-nums">
        {`${item.met}/${item.goals}`}
      </span>
      <span
        className="flex"
        aria-label={t(
          "{stars, plural, =0 {# of 3 stars} one {# of 3 stars} other {# of 3 stars}}",
          { stars },
        )}
        role="img"
      >
        {STARS.map((number) => (
          <StarIcon
            key={number}
            aria-hidden="true"
            className={
              number <= stars ? "fill-success text-success size-3" : "text-muted-foreground size-3"
            }
          />
        ))}
      </span>
    </>
  );
}

export function YourCalls({ history, more, resultHref }: HistoryProps) {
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
    <PageSection id="calls">
      <PageSectionHeader>
        <PageSectionTitle>{t("Your calls")}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>
        {[...history.items, ...(older?.items ?? [])].map((item) => (
          <PastCall key={item.conversationId} href={resultHref(item.conversationId)} item={item} />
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
    </PageSection>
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
          <ListRowDescription className="flex flex-wrap gap-x-2">
            <span>{item.character}</span>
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
