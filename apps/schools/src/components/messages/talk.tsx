"use client";

import { openTalkAction, writeInTalkAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type FamilyQuestion } from "@zoonk/core/schools/families/list-questions";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { type SaidMessage } from "@zoonk/core/schools/messages/see-thread";
import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { MessageView } from "../family/message-view";
import { useMessage } from "../family/use-message";
import { KeptNote } from "./kept-note";
import { Said } from "./said";

const MAX_WORDS = 2000;
/** About a phone's screen of them. */
const MOST_SAID = 6;

type Waiting = readonly Pick<FamilyQuestion, "answer" | "deliveryId" | "language">[];

/** The last few, from the first one nobody read or answered. What's older is a press away. */
function findFirstShown(messages: readonly SaidMessage[], waiting: Waiting): number {
  const isLeft = ({ deliveryId, isMine, isOpened }: SaidMessage) =>
    (!isMine && !isOpened) || waiting.some((question) => question.deliveryId === deliveryId);

  const left = messages.findIndex((said) => isLeft(said));
  const last = messages.length - MOST_SAID;
  const first = left === -1 ? last : Math.min(last, left);

  // One alone is shown, since it fits where "1 earlier" would be.
  return first > 1 ? first : 0;
}

function Write({
  deliveryId,
  isFamily,
  to,
}: {
  deliveryId: string;
  isFamily: boolean;
  to: string;
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    nobodyToTell: isFamily
      ? t({
          description: "To a parent whose words weren't sent. {name} is a teacher who left.",
          message: "{name} doesn’t work at this school anymore.",
          values: { name: to },
        })
      : t("Nobody in this family gets messages now. The office can change that."),
  });

  const [words, setWords] = useState("");

  return (
    <form
      className="bg-background sticky bottom-0 flex items-end gap-2 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        change(() => writeInTalkAction({ deliveryId, words }), { onDone: () => setWords("") });
      }}
    >
      <Textarea
        aria-label={t("Write to {name}", { name: to })}
        className="max-h-48 min-h-11 flex-1 py-2"
        maxLength={MAX_WORDS}
        onChange={(event) => setWords(event.target.value)}
        placeholder={t("Write to {name}", { name: to })}
        rows={1}
        value={words}
      />
      <Button
        aria-label={t("Send")}
        busy={pending}
        className="size-11"
        disabled={words.trim() === ""}
        size="icon-lg"
        type="submit"
      >
        <SendIcon />
      </Button>
    </form>
  );
}

/** What a family and one of the staff said to each other. Reading it here is what marks it as read. */
export function Talk({
  canWrite,
  id,
  isFamily,
  messages,
  other,
  timeZone,
  waiting,
}: {
  canWrite: boolean;
  id: string;
  isFamily: boolean;
  messages: readonly SaidMessage[];
  /** What to call the other person. */
  other: string;
  timeZone: string;
  /** Those of the family's questions nobody answered yet, in every talk. */
  waiting: Waiting;
}) {
  const t = useExtracted();
  // Once somebody reads them nothing closes again under their eyes.
  const [first, setFirst] = useState(() => findFirstShown(messages, waiting));

  const unread = messages
    .filter(({ isMine, isOpened }) => !isMine && !isOpened)
    .map(({ deliveryId }) => deliveryId)
    .join(" ");

  useEffect(() => {
    const toOpen = unread.split(" ").filter(Boolean);
    void Promise.all(toOpen.map((deliveryId) => openTalkAction({ deliveryId })));
  }, [unread]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={cn("flex flex-1 flex-col gap-5", !canWrite && "pb-5")}>
        {first > 0 && (
          <Button
            className="text-muted-foreground self-start"
            edge="start"
            onClick={() => setFirst(0)}
            size="lg"
            variant="ghost"
          >
            {t({
              description:
                "[button] Over the last messages of a conversation: shows the ones before them.",
              message: "{count, number} earlier",
              values: { count: first },
            })}
          </Button>
        )}
        {messages.slice(first).map((said) => (
          <Said
            key={said.id}
            question={waiting.find(({ deliveryId }) => deliveryId === said.deliveryId)}
            said={said}
            timeZone={timeZone}
          />
        ))}
      </div>
      {canWrite && <Write deliveryId={id} isFamily={isFamily} to={other} />}
      <KeptNote />
    </div>
  );
}

/** A message of the school's that asks something, answered on the family's own page as on its link. */
export function OwnMessage({ message, nextHref }: { message: SeenMessage; nextHref?: string }) {
  const deliveryId = message.id;
  const { opened, read } = useMessage({ deliveryId }, message);

  return opened.status === "ready" ? (
    <MessageView
      address={{ deliveryId }}
      isUnderName
      message={opened.message}
      nextHref={nextHref}
      onAnswered={read}
    />
  ) : null;
}
