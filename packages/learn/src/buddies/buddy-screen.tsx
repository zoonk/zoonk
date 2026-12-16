"use client";

import { type ResolvedBuddy } from "@zoonk/core/profile/default-buddy";
import { type ActorHandle, type BuddyActName } from "@zoonk/ui/components/buddy-actor";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getBuddyEnergyState } from "@zoonk/utils/buddy";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import {
  createContext,
  use,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { usePageVisit } from "../_utils/use-page-visit";
import { type AppearanceBuddy, BuddyEditor } from "../appearance/buddy-settings";
import {
  type TutorConversationContent,
  type TutorSituation,
  useTutorConversationContent,
} from "../conversation/tutor-conversation-content";
import { type DecideTutorPlanChange } from "../conversation/tutor-plan-change";
import { type TutorToolActions } from "../conversation/tutor-tool-offer";
import { focusOnPointer } from "../questions/answer-field";
import { PageWithAside } from "../shell/learn-shell";
import {
  type BuddyConversationList,
  BuddyConversations,
  BuddyConversationsDrawer,
} from "./buddy-conversations";
import { BUDDY_COLUMN_CLASS, BuddyHeader } from "./buddy-header";
import { type BuddyHrefs, BuddyNameMenu } from "./buddy-menu";
import { type BuddyStatusView, toLearnBuddy } from "./buddy-status-view";
import { type ConversationDeletion, DeleteConversation } from "./delete-conversation";
import { type LearnBuddy } from "./use-buddy-name";

export { type BuddyConversation, type BuddyConversationList } from "./buddy-conversations";
export { BuddyScreenSkeleton } from "./buddy-screen-skeleton";
export type { BuddyHrefs } from "./buddy-menu";
export { BuddyGoalStart } from "./buddy-goal-start";
export type { BuddyStatusView } from "./buddy-status-view";
export type {
  TutorConversationContent,
  TutorSituation,
} from "../conversation/tutor-conversation-content";

const TutorContentContext = createContext<TutorConversationContent | null>(null);

export function useBuddyTutor(): TutorConversationContent {
  const content = use(TutorContentContext);

  if (!content) {
    throw new Error("useBuddyTutor must be used inside BuddyScreen");
  }

  return content;
}

type BuddyScreenActions = {
  decidePlanChange: DecideTutorPlanChange;
  deletion?: ConversationDeletion;
  saveBuddy: (buddy: AppearanceBuddy) => Promise<boolean>;
  tools: TutorToolActions;
};

function useBuddyChanges({
  initial,
  saveBuddy,
}: {
  initial: ResolvedBuddy;
  saveBuddy: BuddyScreenActions["saveBuddy"];
}) {
  const [current, setCurrent] = useOptimistic(initial);
  const [, startTransition] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const latestSave = useRef(0);

  function save(next: AppearanceBuddy) {
    latestSave.current += 1;
    const request = latestSave.current;

    startTransition(async () => {
      setCurrent({ ...next, picked: true });
      const { data: saved } = await safeAsync(() => untilNavigation(saveBuddy(next)));

      if (saved === LEFT) {
        return;
      }

      // A toast, not a line on the page, so a failed save moves nothing under it.
      if (request === latestSave.current && !saved) {
        saveFailed();
      }
    });
  }

  return { current, save };
}

function focusComposerOnPointer(column: HTMLElement | null) {
  focusOnPointer(column?.querySelector("textarea") ?? null);
}

function useFocusComposerOnPointer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = document.activeElement;

    if (
      !ref.current?.contains(active) &&
      !active?.closest('[role="menu"], [role="alertdialog"], [role="dialog"]')
    ) {
      focusComposerOnPointer(ref.current);
    }
  }, []);

  return ref;
}

function PickBuddyButton({ onPick }: { onPick: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-haspopup="dialog"
      className="min-h-control h-auto max-w-full py-2 wrap-anywhere whitespace-normal"
      onClick={onPick}
      size="lg"
      variant="outline"
    >
      {t("Choose your buddy")}
    </Button>
  );
}

/**
 * Only while awake: asleep it naps on, and glowing it's already beaming, so a smile would swap its
 * face away.
 */
function useChatFace(buddy: LearnBuddy) {
  const face = useRef<ActorHandle<BuddyActName>>(null);
  const awake = getBuddyEnergyState(buddy.energy, { studiedToday: buddy.studiedToday }) === "awake";

  const react = (act: BuddyActName) => {
    if (awake) {
      void face.current?.play(act);
    }
  };

  return { face, onAnswered: () => react("smile"), onAsked: () => react("glance") };
}

export function BuddyScreen({
  actions,
  children,
  conversations,
  hrefs,
  situation,
  status,
}: {
  actions: BuddyScreenActions;
  children: React.ReactNode;
  /** Null for a guest, who can't ask and so has none. */
  conversations: BuddyConversationList | null;
  hrefs: BuddyHrefs;
  situation: TutorSituation;
  status: BuddyStatusView;
}) {
  const t = useExtracted();
  const { visit } = usePageVisit();
  const [deleting, setDeleting] = useState<{ id: string; visit: number } | null>(null);
  const { deletion } = actions;

  if (deleting && (deleting.id !== deletion?.id || deleting.visit !== visit)) {
    setDeleting(null);
  }

  const [editing, setEditing] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const columnRef = useFocusComposerOnPointer();

  const { current, save } = useBuddyChanges({
    initial: status.buddy,
    saveBuddy: actions.saveBuddy,
  });

  const buddy = toLearnBuddy({ buddy: current, status });
  const chatFace = useChatFace(buddy);

  const content = useTutorConversationContent({
    buddy,
    decide: actions.decidePlanChange,
    situation,
    tools: actions.tools,
  });

  const name = content.identity.name;

  const tutorContent: TutorConversationContent = {
    ...content,
    greetingAction: current.picked ? undefined : (
      <PickBuddyButton onPick={() => setEditing(true)} />
    ),
    onAnswered: chatFace.onAnswered,
    onAsked: chatFace.onAsked,
  };

  return (
    <PageWithAside
      aside={
        conversations && (
          <BuddyConversations
            list={conversations}
            onOpen={() => focusComposerOnPointer(columnRef.current)}
          />
        )
      }
      asideClassName="hidden"
      asideLabel={t("Conversations")}
      className="flex-1"
    >
      <div
        className={cn(BUDDY_COLUMN_CLASS, "gap-0 [&>header]:mb-3")}
        data-slot="buddy-screen"
        ref={columnRef}
      >
        <BuddyHeader
          buddy={buddy}
          collection={{ counts: status.collection, href: hrefs.collection }}
          energyHref={hrefs.energy}
          faceRef={chatFace.face}
          name={name}
          nameMenu={
            <BuddyNameMenu
              buddy={current}
              deletion={
                deletion && {
                  disabled: deletion.disabled,
                  open: () => setDeleting({ id: deletion.id, visit }),
                }
              }
              hrefs={hrefs}
              name={name}
              onConversations={
                conversations && conversations.conversations.length > 0
                  ? () => setBrowsing(true)
                  : null
              }
              onEdit={() => setEditing(true)}
            />
          }
        />

        <TutorContentContext value={tutorContent}>{children}</TutorContentContext>
      </div>

      {conversations && (
        <BuddyConversationsDrawer list={conversations} onOpenChange={setBrowsing} open={browsing} />
      )}

      {deletion && deleting?.id === deletion.id && deleting.visit === visit && (
        <DeleteConversation
          conversation={deletion}
          key={deletion.id}
          memory={hrefs.memory}
          name={name}
          onClose={() => setDeleting((shown) => (shown === deleting ? null : shown))}
        />
      )}
      {editing && (
        <BuddyEditor
          initial={{ glasses: current.glasses, kind: current.kind, name: current.name ?? "" }}
          look={buddy}
          onClose={() => setEditing(false)}
          picked={current.picked}
          onSave={(choice) => {
            setEditing(false);

            save({ glasses: choice.glasses, kind: choice.kind, name: choice.name.trim() || null });
          }}
        />
      )}
    </PageWithAside>
  );
}
