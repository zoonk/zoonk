"use client";

import { getTeachPath } from "@/lib/school-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PlanView, isSentBack, isToRead, isToSend } from "./plan-parts";
import { type PlanActions } from "./use-plan-actions";

type Props = {
  actions: PlanActions;
  /** Asks what should change. */
  onChange: () => void;
  /** Before its day there's a class to prepare, and nobody to start it with. */
  onPrint?: () => void;
  /** Writes to the other one of the two. */
  onWrite: () => void;
  view: PlanView;
};

function ReaderActions({ actions, onWrite }: Pick<Props, "actions" | "onWrite">) {
  const t = useExtracted();

  return (
    <>
      <Button disabled={actions.busy} onClick={onWrite} size="xl" variant="outline">
        {t({
          description: "[button] Sends a plan back to its teacher with what to change.",
          message: "Ask for a change",
        })}
      </Button>
      <EnterButton
        busy={actions.busy}
        onClick={() => actions.write({ state: "approved", words: "" })}
      >
        {t({ description: "Someone read this plan and it's fine.", message: "Looks good" })}
      </EnterButton>
    </>
  );
}

function TheClass({ onPrint, sessionId }: Pick<Props, "onPrint"> & { sessionId: string }) {
  const t = useExtracted();

  return onPrint ? (
    <EnterButton onClick={onPrint}>
      <PrinterIcon aria-hidden="true" data-icon="inline-start" />
      {t({ description: "Prints this page.", message: "Print" })}
    </EnterButton>
  ) : (
    <EnterLink href={getTeachPath(sessionId)}>
      {t({ description: "[button] A teacher starts giving a class.", message: "Start class" })}
    </EnterLink>
  );
}

/** Whoever teaches it: what's asked of them first, and the class itself after that. */
function TeacherActions({ actions, onChange, onPrint, onWrite, view: { seen } }: Props) {
  const t = useExtracted();
  const change = t({ description: "Changes a class plan as asked.", message: "Change it" });

  if (isSentBack(seen)) {
    return (
      <>
        <Button disabled={actions.busy} onClick={onWrite} size="xl" variant="outline">
          {t("Write back")}
        </Button>
        {seen.may.askAi && (
          <EnterButton disabled={actions.busy} onClick={onChange}>
            {change}
          </EnterButton>
        )}
      </>
    );
  }

  return (
    <>
      {seen.may.askAi && (
        <Button disabled={actions.busy} onClick={onChange} size="xl" variant="outline">
          {change}
        </Button>
      )}
      {seen.review && isToSend(seen) ? (
        <EnterButton busy={actions.busy} onClick={actions.send}>
          {t({
            description: "[button] Sends a changed plan back to whoever asked for the change.",
            message: "Send it again",
          })}
        </EnterButton>
      ) : (
        <TheClass onPrint={onPrint} sessionId={seen.id} />
      )}
    </>
  );
}

/** The page's one next step: read it, change it, print it, start it, or take it to their next class once it's over. */
export function PlanBar(props: Props) {
  const t = useExtracted();
  const { actions, onWrite, view } = props;
  const { next, page, seen } = view;

  const nextClass = seen.state === "taught" && next && (
    <EnterButton busy={actions.busy} onClick={actions.planNext}>
      {t({
        description: "[button] Puts a topic on a class's calendar. {name} is the class.",
        message: "Use it with {name}",
        values: { name: next.className },
      })}
    </EnterButton>
  );

  const hasStart = seen.may.change && !seen.may.read && page.content !== null;

  if (!nextClass && !hasStart && !isToRead(seen)) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        {nextClass}
        {!nextClass && isToRead(seen) && <ReaderActions actions={actions} onWrite={onWrite} />}
        {!nextClass && !isToRead(seen) && <TeacherActions {...props} />}
      </BottomBarActions>
    </BottomBar>
  );
}
