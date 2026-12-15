"use client";

import { type LanguageUnitView } from "@zoonk/core/view-models/language/language-view-contract";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { PauseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { EnterButton, EnterLink } from "../../_components/enter-button";
import { type CallLimit, useLiveLimit } from "../../_components/help-limit-notice";
import { KindDot } from "../../_components/kind-tile";
import {
  ListRow,
  ListRowButton,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../../_components/list-group";
import { SheetHeader } from "../../_components/sheet-header";
import { StatusRegion } from "../../_components/status-region";
import { GateWords } from "../../_components/subscribe-gate";
import { useFormatDuration } from "../../_utils/time-format";
import { useHeldSlot } from "../../_utils/use-held-slot";
import { WritingWait } from "../../generation/writing-wait";
import { useLearnRoutes } from "../../learn-context";
import { CallLimitWords } from "../conversation/call-limit-message";
import { CallReason } from "../conversation/conversation-parts";
import { type CallStartOutcome, useCallStart } from "../conversation/use-call-start";

function MinuteChips({
  choices,
  onChange,
  selected,
}: {
  choices: number[];
  onChange: (minutes: number) => void;
  selected: number;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const name = useId();

  return (
    <fieldset className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-1.5">
      <legend className="mb-2 text-sm font-medium">{t("Call length")}</legend>
      {choices.map((minutes) => (
        <label
          className={cn(
            "border-input text-muted-foreground min-h-control flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none",
            "hover:bg-muted/60 has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px]",
            "has-checked:bg-selected-tint has-checked:text-foreground has-checked:hover:bg-selected-tint contrast-more:has-checked:border-input has-checked:border-transparent",
          )}
          key={minutes}
        >
          <RadioInput
            checked={selected === minutes}
            className="sr-only"
            name={name}
            onChange={() => onChange(minutes)}
            value={minutes}
          />
          <span className="font-mono tabular-nums">{formatDuration(minutes)}</span>
        </label>
      ))}
    </fieldset>
  );
}

function CallsPausedMessage({ className }: { className: string }) {
  const t = useExtracted();

  return (
    <CallReason className={className} role="alert" title={t("Calls are paused")}>
      <p className="text-muted-foreground text-sm">
        {t({
          description:
            'Under the title "Calls are paused": the pause applies to every learner, not only this one.',
          message: "It's the same for everyone right now. Try again later.",
        })}
      </p>
    </CallReason>
  );
}

function CallSetup({
  conversation,
  onStart,
}: {
  conversation: LanguageUnitView["conversation"];
  onStart: (minutes: number) => Promise<CallStartOutcome>;
}) {
  const t = useExtracted();
  const [minutes, setMinutes] = useState(conversation.defaultMinutes);
  const call = useCallStart({ onStart: () => onStart(minutes) });
  const limit = useLiveLimit(call.limit ?? conversation.limit);
  const slot = useHeldSlot<HTMLDivElement>(limit !== null);

  if (conversation.paused) {
    return <CallsPausedMessage className="pt-4" />;
  }

  if (call.writing) {
    return (
      <WritingWait
        hint={t("Your call opens as soon as it's ready.")}
        kind="conversationCall"
        writing={call.writing}
      />
    );
  }

  const isLocked = conversation.plusMinutes.includes(minutes);
  const lockedLine = t("Longer calls need a subscription");

  const choices = [...conversation.minutes, ...conversation.plusMinutes].toSorted(
    (first, second) => first - second,
  );

  return (
    <div className="flex flex-col gap-5">
      {choices.length > 0 && (
        <MinuteChips choices={choices} onChange={setMinutes} selected={minutes} />
      )}
      <div className="flex flex-col gap-2">
        {/* The line's space is kept for a Plus-only length and for a limit's words once it lifts,
            so the action under it never moves. */}
        <div
          className="grid text-sm [&:not([data-held]):not(:has(>:not(:empty)))]:contents"
          ref={slot}
        >
          {conversation.plusMinutes.length > 0 && (
            <p aria-hidden="true" className="invisible col-start-1 row-start-1 font-medium">
              {lockedLine}
            </p>
          )}
          <StatusRegion className="col-start-1 row-start-1">
            {limit ? (
              <CallLimitWords limit={limit} />
            ) : (
              isLocked && <GateWords title={lockedLine} />
            )}
          </StatusRegion>
        </div>

        <CallSetupAction
          isLocked={isLocked}
          limit={limit}
          onStart={call.start}
          starting={call.isStarting}
        />
      </div>
      {call.failed && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("The call didn't start. Try again in a moment.")}
        </p>
      )}
      {call.paused && <CallsPausedMessage className="py-0" />}
    </div>
  );
}

/** Where Continue sits, the way on when a call can't start: the same box in every state. */
function CallSetupAction({
  isLocked,
  limit,
  onStart,
  starting,
}: {
  isLocked: boolean;
  limit: CallLimit | null;
  onStart: () => void;
  starting: boolean;
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  if (limit?.tier === "guest") {
    // Sign-up leaves the app's router, so it's a full page load.
    return (
      <EnterLink className="w-full" href={routes.signUp} link={DocumentLink} size="lg">
        {t("Create a free account")}
      </EnterLink>
    );
  }

  if (isLocked || limit?.tier === "free") {
    return (
      <EnterLink className="w-full" href={routes.upgrade} size="lg">
        {t("Subscribe")}
      </EnterLink>
    );
  }

  return (
    // It opens the call's intro, whose button is the one that calls.
    <EnterButton
      busy={starting}
      className="w-full"
      disabled={limit !== null}
      onClick={onStart}
      size="lg"
    >
      {t("Continue")}
    </EnterButton>
  );
}

export function PracticeCallSheet({
  conversation,
  onOpenChange,
  onStart,
  open,
}: {
  conversation: LanguageUnitView["conversation"];
  onOpenChange: (open: boolean) => void;
  onStart: (minutes: number) => Promise<CallStartOutcome>;
  open: boolean;
}) {
  const t = useExtracted();
  const { character } = conversation;

  const start = async (minutes: number) => {
    const started = await onStart(minutes);

    if (started === true) {
      // The router preserves this page: returning opens a fresh setup, never its pending start.
      onOpenChange(false);
    }

    return started;
  };

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <DrawerTitle>{t("Practice a conversation")}</DrawerTitle>
            {character && (
              <DrawerDescription>
                {t("with {name} · {role}", { name: character.name, role: character.role })}
              </DrawerDescription>
            )}
          </div>
        </SheetHeader>
        <DrawerContent className="pt-3">
          {open && <CallSetup conversation={conversation} onStart={start} />}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

export function PracticeConversation({
  conversation,
  onStart,
}: {
  conversation: LanguageUnitView["conversation"];
  onStart: (minutes: number) => Promise<CallStartOutcome>;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const { character } = conversation;

  if (conversation.paused) {
    return (
      <ListRow>
        <ListRowLeading>
          <KindDot kind="conversation" />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="text-muted-foreground">
            {t("Practice a conversation")}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <PauseIcon aria-hidden="true" className="size-3.5 fill-current" />
          {t({
            description:
              "[status] On a row whose calls can't start right now because calls are paused",
            message: "Paused",
          })}
        </ListRowTrailing>
        <ListRowChevronSpace />
      </ListRow>
    );
  }

  return (
    <>
      <ListRowButton aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ListRowLeading>
          <KindDot kind="conversation" />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{t("Practice a conversation")}</ListRowTitle>
          {character && (
            <ListRowDescription>
              {t("with {name} · {role}", { name: character.name, role: character.role })}
            </ListRowDescription>
          )}
        </ListRowContent>
      </ListRowButton>

      <PracticeCallSheet
        conversation={conversation}
        onOpenChange={setOpen}
        onStart={onStart}
        open={open}
      />
    </>
  );
}
