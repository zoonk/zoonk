"use client";

import { type Enter, type NoGlyph } from "@zoonk/ui/components/enter-button";
import { HELD_ASK_ATTRIBUTE } from "@zoonk/ui/lib/held-press-controls";
import { cn } from "@zoonk/ui/lib/utils";
import { useRef } from "react";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { useFocusOnRemovedControl } from "../_components/suggestion-focus";
import { TaskClose } from "../_components/task-close";
import {
  TaskHeader,
  TaskHeaderBar,
  TaskHeaderProgress,
  TaskHeaderSegments,
  TaskHeaderSide,
  type TaskSegment,
} from "../_components/task-header";
import { useFrameKeyboard } from "../_components/task-keyboard";
import {
  TaskActionBar,
  TaskAside,
  type TaskAsideWidth,
  TaskBody,
  TaskHeaderMiddle,
  getTaskAsideRootProps,
} from "../_components/task-layout";
import { goBackToApp, isPlainClick } from "./app-history";
import { type TaskExitConfirmation, type TaskExitDialog } from "./task-exit-dialog";

export type TaskFrameAside = {
  children?: React.ReactNode;
  footer?: React.ReactNode;
  label: string;
  meta?: React.ReactNode;
  title?: React.ReactNode;
  width?: TaskAsideWidth;
};

const FIT_CLASS = {
  always: {
    body: "keyboard-fills:min-h-dvh min-h-0",
    root: "bar-scroll-scope keyboard-fills:h-auto keyboard-fills:min-h-dvh keyboard-fills:overflow-visible h-dvh overflow-hidden data-keyboard:fixed data-keyboard:inset-x-0 data-keyboard:top-(--task-top) data-keyboard:bottom-(--task-bottom) data-keyboard:h-auto data-keyboard:min-h-0",
  },
  lg: {
    body: "lg:bar-scroller lg:min-h-0 lg:overflow-y-auto",
    root: "lg:bar-scroll-scope lg:h-dvh lg:overflow-hidden",
  },
} as const;

function FrameProgress({ progress }: Pick<React.ComponentProps<typeof TaskFrame>, "progress">) {
  if (!progress) {
    return null;
  }

  if ("bar" in progress) {
    return progress.bar;
  }

  return progress.segments ? (
    <TaskHeaderSegments
      groups={progress.groups}
      label={progress.label}
      segments={progress.segments}
      value={progress.value}
    />
  ) : (
    <TaskHeaderProgress label={progress.label} value={progress.value} />
  );
}

export function TaskFrame({
  aside,
  bar: ownBar,
  beforeExit,
  children,
  confirmExit = null,
  bodyAs: Body = "main",
  escHeld = false,
  exitAsk,
  exitDialog,
  exitHref,
  exitToApp = false,
  fit,
  footer,
  footerNote,
  headerEnd,
  headerTitle,
  progress,
  under,
}: {
  aside?: TaskFrameAside | null;
  /** A screen's own `TaskActionBar`, in `footer`'s place, where the screen draws the bar itself. */
  bar?: React.ReactNode;
  /**
   * A promise for work still being saved, which leaving waits for; null when nothing is in flight.
   */
  beforeExit?: () => Promise<unknown> | null;
  children: React.ReactNode;
  /** Asked first, by the ✕ and by Esc, while leaving would lose something. */
  confirmExit?: TaskExitConfirmation | null;
  bodyAs?: "main" | "section";
  /** `TaskClose`'s `escHeld`. */
  escHeld?: boolean;
  /** `TaskClose`'s `ask`. */
  exitAsk?: React.ReactNode;
  exitDialog?: typeof TaskExitDialog;
  /** Null while leaving would lose work, such as a call being saved. */
  exitHref: string | null;
  exitToApp?: boolean;
  /**
   * `lg` keeps the frame to the window's height from `lg`, so the body scrolls between the header
   * and the bar. `always` does it at every width for a body that scrolls itself, unpadded, and
   * keeps it to what an on-screen keyboard leaves in sight.
   */
  fit?: "always" | "lg";
  footer?: React.ReactNode;
  /**
   * An error or status line drawn over the screen above the bar, so the bar's buttons never move.
   * It needs a `footer`: the bar it sits on.
   */
  footerNote?: React.ReactNode;
  headerEnd?: React.ReactNode;
  headerTitle?: React.ReactNode;
  /** `value` is 0 to 100; `segments` draws one per question, and `bar` a bar of the task's own. */
  progress?:
    | { bar: React.ReactNode }
    | {
        groups?: readonly number[];
        label: string;
        segments?: readonly TaskSegment[];
        value: number;
      };
  /** Pinned under the bar with it, such as the face of whoever the task is with, on a ground of its own. */
  under?: { children: React.ReactNode; style?: React.CSSProperties } | null;
}) {
  const asideRoot = aside ? getTaskAsideRootProps({ width: aside.width }) : null;
  const frame = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useFrameKeyboard(frame, fit === "always");
  useFocusOnRemovedControl(frame, () => bar.current ?? body.current);

  return (
    <div
      className={cn(
        "bg-background text-foreground flex min-h-dvh flex-col",
        fit && FIT_CLASS[fit].root,
        asideRoot?.className,
      )}
      data-aside={asideRoot?.["data-aside"]}
      data-fit={fit}
      data-slot="task-frame"
      ref={frame}
    >
      <TaskHeader className="bg-background sticky top-0" style={under?.style}>
        <TaskHeaderBar>
          <TaskHeaderSide align="start">
            <TaskClose
              ask={exitAsk}
              beforeExit={beforeExit}
              confirm={confirmExit}
              confirmationDialog={exitDialog}
              escHeld={escHeld}
              href={exitHref}
              toApp={exitToApp}
            />
          </TaskHeaderSide>
          <TaskHeaderMiddle className="text-foreground text-sm font-medium">
            {headerTitle}
          </TaskHeaderMiddle>
          <TaskHeaderSide align="end">{headerEnd}</TaskHeaderSide>
        </TaskHeaderBar>

        <FrameProgress progress={progress} />
        {under?.children}
      </TaskHeader>

      <Body
        className={cn("flex flex-1 flex-col outline-none", fit && FIT_CLASS[fit].body)}
        data-slot="task-frame-body"
        ref={body}
        tabIndex={-1}
      >
        {fit === "always" ? children : <TaskBody>{children}</TaskBody>}
      </Body>

      {ownBar}

      {footer && (
        <TaskActionBar note={footerNote} ref={bar} tabIndex={-1}>
          {footer}
        </TaskActionBar>
      )}

      {aside && <TaskFrameAsidePanel aside={aside} />}
    </div>
  );
}

/** A task's aside, drawn from what its screen passes as `aside`. */
export function TaskFrameAsidePanel({ aside }: { aside: TaskFrameAside }) {
  return (
    <TaskAside footer={aside.footer} label={aside.label} meta={aside.meta} title={aside.title}>
      {aside.children}
    </TaskAside>
  );
}

/** `asks`: its press asks for the microphone, so a press made before the page hydrates asks in the tap. */
export function TaskMainButton({
  asks,
  busy = false,
  children,
  className,
  disabled = false,
  enter,
  onClick,
}: NoGlyph & {
  asks?: "microphone";
  busy?: boolean;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  enter?: Enter;
  onClick: () => void;
}) {
  return (
    <EnterButton
      busy={busy}
      className={className}
      {...{ [HELD_ASK_ATTRIBUTE]: asks }}
      disabled={disabled}
      enter={enter}
      onClick={onClick}
    >
      {children}
    </EnterButton>
  );
}

export function TaskMainLink({
  busy,
  children,
  className,
  href,
  ref,
  toApp = false,
}: NoGlyph & {
  busy?: boolean;
  children: React.ReactNode;
  className?: string;
  href: string;
  ref?: React.Ref<HTMLAnchorElement>;
  toApp?: boolean;
}) {
  const onClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (toApp && isPlainClick(event) && goBackToApp()) {
      event.preventDefault();
    }
  };

  return (
    <EnterLink busy={busy} className={className} href={href} onClick={onClick} ref={ref}>
      {children}
    </EnterLink>
  );
}
