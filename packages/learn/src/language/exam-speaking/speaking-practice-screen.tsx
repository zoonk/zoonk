"use client";

import {
  type CallSource,
  type UnitCall,
  type UnitCalls,
} from "@zoonk/core/language/conversations/call-page-contract";
import { GraduationCapIcon, HistoryIcon, PencilIcon, TimerIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { toHelpLimit, useLimitSentence } from "../../_components/comes-back-words";
import { CoverShelf } from "../../_components/cover";
import { CoverFrame } from "../../_components/cover-frame";
import { EnterLink } from "../../_components/enter-button";
import { HeldCover } from "../../_components/held-cover";
import {
  type CallLimit,
  needsAccount,
  useCallLimitLine,
  useLiveLimit,
} from "../../_components/help-limit-notice";
import { ListGroup, ListRowIconLink } from "../../_components/list-group";
import { Page, PageTitle } from "../../_components/page";
import { LearnPageBar } from "../../shell/learn-bar";
import { useCallLimitTitle } from "../conversation/call-limit-message";
import { useRefusalCopy } from "../conversation/call-refusal-copy";
import { useSpeakingMockTitle } from "../conversation/conversation-labels";
import { useUnitCallName } from "../conversation/use-unit-call-name";

type Preview = (source: CallSource) => string;

const SUBJECT = { kind: "conversation" } as const;

function useCallWords() {
  const t = useExtracted();
  const callName = useUnitCallName();

  return (unit: UnitCall | null) => {
    if (!unit) {
      return { line: null, title: t("What do you want to talk about?") };
    }

    return {
      line: unit.situation ?? t("A short voice call with an AI character, about this unit."),
      title: unit.character ? callName({ characterName: unit.character }).title : unit.title,
    };
  };
}

function HeldCallLine({ limit }: { limit: CallLimit }) {
  const sentence = useLimitSentence();
  const title = useCallLimitTitle(limit);
  const words = useCallLimitLine(limit);

  return (
    <span className={words.provisional ? "invisible" : undefined}>
      {sentence({ ...words, title })}
    </span>
  );
}

function CallCover({
  calls: { call, current },
  limit,
  preview,
}: {
  calls: UnitCalls;
  limit: CallLimit | null;
  preview: Preview;
}) {
  const t = useExtracted();
  const { callsPaused } = useRefusalCopy();
  const { line, title } = useCallWords()(current);

  if (call.paused) {
    return <CoverFrame line={callsPaused.text} subject={SUBJECT} title={callsPaused.title} />;
  }

  if (limit) {
    const held = toHelpLimit(limit);

    return (
      <HeldCover
        limit={held}
        line={needsAccount(held) ? line : <HeldCallLine limit={limit} />}
        subject={SUBJECT}
        title={title}
      />
    );
  }

  return (
    <CoverFrame line={line} subject={SUBJECT} title={title}>
      <EnterLink
        aria-description={title}
        href={preview(
          current ? { chapterId: current.chapterId, kind: "practice" } : { kind: "personal" },
        )}
        size="lg"
      >
        {t({
          description: "[start-button] Button that starts a learning activity.",
          message: "Start",
        })}
      </EnterLink>
    </CoverFrame>
  );
}

export function SpeakingPracticeScreen({
  backHref,
  calls,
  callsHref,
  examHref,
  preview,
}: {
  backHref: string;
  calls: UnitCalls;
  callsHref: string;
  examHref: string;
  preview: Preview;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const mockTitle = useSpeakingMockTitle();
  const limit = useLiveLimit(calls.call.limit);
  const canCall = !calls.call.paused && !limit;

  return (
    <article className="flex min-w-0 flex-col">
      <LearnPageBar back={{ href: backHref }} root title={t("Speaking")} />
      <Page>
        <PageTitle>{t("Speaking")}</PageTitle>
        <CoverShelf>
          <CallCover calls={calls} limit={limit} preview={preview} />
        </CoverShelf>
        <ListGroup className="empty:hidden">
          {canCall && calls.current && (
            <ListRowIconLink
              href={preview({ kind: "personal" })}
              icon={<PencilIcon />}
              title={t({
                description:
                  "A row that opens the choice of what to talk about in a voice call, instead of the suggested one. A subject of everyday conversation, never a topic of a course or an exam.",
                message: "Choose another topic",
              })}
            />
          )}
          {calls.hasPaper && (
            <ListRowIconLink
              href={examHref}
              icon={<GraduationCapIcon />}
              title={t("Speaking exam")}
            />
          )}
          {canCall && calls.mock && (
            <ListRowIconLink
              href={preview({ kind: "speakingMock" })}
              icon={<TimerIcon />}
              title={mockTitle(calls.mock)}
            />
          )}
          {calls.finished > 0 && (
            <ListRowIconLink
              href={callsHref}
              icon={<HistoryIcon />}
              title={t("Your calls")}
              trailing={format.number(calls.finished)}
            />
          )}
        </ListGroup>
      </Page>
    </article>
  );
}
