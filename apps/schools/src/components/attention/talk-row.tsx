"use client";

import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { CircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { tickTalkAction } from "./talk-actions";
import { type TalkChange } from "./talk-cover";
import { useTalkChange } from "./use-talk-change";

const FACE = 40;

/** One student somebody is on: what was agreed and whose it is, with the circle that says it's done. */
export function TalkItem({
  canChange,
  onChange,
  onOpen,
  onStale,
  talk: { name, nextStep, owner, personId, state },
}: {
  canChange: boolean;
  onChange: TalkChange;
  onOpen: () => void;
  /** Somebody changed this step first, so what's on the screen is read again. */
  onStale: () => void;
  talk: TalkRow;
}) {
  const t = useExtracted();
  const { change, pending } = useTalkChange(onStale);
  const isDone = state === "done";

  return (
    <ListRow className="items-center">
      <div className="flex min-w-0 flex-1">
        <button
          aria-haspopup="dialog"
          className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3.5 rounded-lg text-start outline-none focus-visible:ring-[3px]"
          onClick={onOpen}
          type="button"
        >
          <PersonFace isNamed person={{ id: personId, name }} size={FACE} />
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
            <ListRowDescription className="wrap-anywhere">
              <FactSegments facts={[nextStep, owner?.name]} />
            </ListRowDescription>
          </ListRowContent>
        </button>
      </div>
      <Button
        aria-label={t({
          description: "[toggle] A step about a student was done.",
          message: "Mark as done",
        })}
        aria-pressed={isDone}
        disabled={!canChange || pending}
        edge="end"
        icon={
          isDone ? (
            <DoneMark className="size-5" />
          ) : (
            <CircleIcon aria-hidden="true" className="text-input size-6" />
          )
        }
        onClick={() =>
          change(() => tickTalkAction({ isDone: !isDone, nextStep: nextStep ?? "", personId }), {
            onDone: () => onChange({ state: isDone ? "planned" : "done" }),
          })
        }
        size="icon-bar"
        variant="ghost"
      />
    </ListRow>
  );
}
