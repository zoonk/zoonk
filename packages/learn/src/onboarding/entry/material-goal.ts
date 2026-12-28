"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { type AttachBound, type AttachedSource, type SentMaterial } from "../onboarding-actions";
import { type MaterialIntent } from "./material-intent";
import { type MaterialStorage, keepStartMaterial } from "./unsent-material";
import { type SettledRead, settleReads } from "./use-follow-reading";

/** What a chip draws as its mark; a draft brought back from the server says none. */
export type MaterialKind = "file" | "image" | "link" | "text";

/**
 * `missing` once a send was refused because it's gone; adding it again brings an unmarked one.
 * `adding` while a file or link is on its way, under this device's own id until it's in. `held`
 * stays on this device until the goal is sent: pasted text, and a guest's link. `text` is a paste's
 * words, kept for the visit so it can be read or put back. `overBound` is a guest's material past
 * their bounds, refused whole: its chip says why, and it's never sent.
 */
export type StartAttachment = AttachedSource & {
  adding?: boolean;
  held?: boolean;
  kind?: MaterialKind;
  missing?: boolean;
  overBound?: AttachBound;
  /** A photo's own picture, drawn as its chip's mark. */
  preview?: string;
  text?: string;
  url?: string;
};

/** What the learner attached on Start; editing a draft brings back its own, with what this visit knew. */
export function useStartMaterial({
  restore: restoreEntry,
  unsent,
}: {
  restore: boolean;
  unsent?: MaterialStorage;
}) {
  const question = useRef<HTMLTextAreaElement>(null);
  const [attached, setAttached] = useState<StartAttachment[]>(() => unsent?.sources ?? []);
  const t = useExtracted();
  // oxlint-disable-next-line react/hook-use-state -- The revision belongs to this visit, even as the entry screen unmounts.
  const [storage] = useState(() => unsent && keepStartMaterial(unsent, restoreEntry));

  const clear = () => {
    void storage?.save([], "").then((saved) => {
      if (!saved) {
        showErrorToast(t("We couldn’t save your material."));
      }
    });
  };

  const restore = (draft: Pick<OnboardingDraftView, "sources">) =>
    setAttached((current) =>
      draft.sources.map((source) => {
        const known = current.find((item) => item.id === source.id);
        return { kind: known?.kind, preview: known?.preview, text: known?.text, ...source };
      }),
    );

  const markMissing = (sourceIds: readonly string[]) =>
    setAttached((current) =>
      current.map((source) => ({ ...source, missing: sourceIds.includes(source.id) })),
    );

  const settle = (settled: SettledRead[]) =>
    setAttached((current) => settleReads({ settled, sources: current }));

  return { attached, clear, markMissing, question, restore, setAttached, settle, storage };
}

export type StartMaterial = ReturnType<typeof useStartMaterial>;

function useMaterialGoal() {
  const t = useExtracted();

  return ({ attached, intent }: { attached: AttachedSource[]; intent: MaterialIntent | null }) => {
    const titles = attached.map((source) => source.title || t("my notes")).join(", ");

    return intent === "exam"
      ? t({
          description:
            "The learner's goal, in their words: studying for an exam, not writing one. {titles} lists the titles of their study material.",
          message: "Prepare for an exam on my material: {titles}",
          values: { titles },
        })
      : t("Understand my material: {titles}", { titles });
  };
}

/**
 * Words say what the learner wants, so their material goes without a choice and the reading of the
 * words decides; material sent with no words asks first. "Ask questions" starts no goal.
 */
export function useSubmitGoal({
  material: { restore },
  onAsk,
  onChoose,
  understand,
}: {
  material: Pick<StartMaterial, "restore">;
  onAsk: (words: string) => void;
  onChoose: () => void;
  understand: (input: { goal: string; material: SentMaterial; words?: string }) => void;
}) {
  const materialGoal = useMaterialGoal();

  const submit = ({
    attached,
    intent = null,
    typed,
  }: {
    attached: readonly AttachedSource[];
    intent?: MaterialIntent | null;
    typed: string;
  }) => {
    if (attached.length > 0 && !typed && !intent) {
      onChoose();
      return;
    }

    if (attached.length > 0 && intent === "questions") {
      onAsk(typed);
      return;
    }

    const chosen = typed || intent === "questions" ? undefined : (intent ?? undefined);
    const sourceIds = attached.map((source) => source.id);

    understand({
      goal: typed || materialGoal({ attached: [...attached], intent }),
      material: sourceIds.length > 0 ? { materialIntent: chosen, sourceIds } : {},
      words: typed,
    });
  };

  /** New words decide again, so the draft's material goes without the intent its old words gave. */
  const rewrite = ({ draft, goal }: { draft: OnboardingDraftView; goal: string }) => {
    restore(draft);
    const sourceIds = draft.sources.map((source) => source.id);
    understand({ goal, material: sourceIds.length > 0 ? { sourceIds } : {} });
  };

  const replace = (draft: OnboardingDraftView, sources: AttachedSource[]) => {
    restore({ sources });

    understand({
      goal: draft.prompt,
      material: {
        answersFrom: draft.id,
        materialIntent: draft.materialIntent ?? undefined,
        sourceIds: sources.map((source) => source.id),
      },
    });
  };

  return { replace, rewrite, submit };
}
