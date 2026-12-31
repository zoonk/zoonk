"use client";
import { type CallHistory } from "@zoonk/core/language/conversations/call-page-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { Page, PageTitle } from "../../_components/page";
import { useCountOf } from "../../_utils/count-of";
import { useFormatMomentDate } from "../../_utils/iso-date";
import { LearnPageBar } from "../../shell/learn-bar";
import { useBandRange } from "../conversation/use-band-range";
import { useTaskActivity } from "./exam-speaking-labels";

type PastCallView = CallHistory["items"][number];

export function LevelScore({
  atLevel,
  level,
  rated,
}: Pick<PastCallView, "atLevel" | "level" | "rated">) {
  const count = useCountOf();

  return rated && atLevel !== null ? (
    <span>{[level, count(atLevel, rated)].join(" · ")}</span>
  ) : null;
}

function Score({ item }: { item: PastCallView }) {
  const range = useBandRange();
  const { bandHigh, bandLow } = item;

  return bandHigh !== null && bandLow !== null ? (
    range({ bandHigh, bandLow })
  ) : (
    <LevelScore {...item} />
  );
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

function PastCall({ item, href }: { item: PastCallView; href: string }) {
  const date = useFormatMomentDate();
  const activity = useTaskActivity();
  const { activity: task, title } = item;

  return (
    <ListRowLink href={href}>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{task ? activity({ activity: task, name: title }) : title}</ListRowTitle>
          <ListRowDescription>
            {item.character}
            {" · "}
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
