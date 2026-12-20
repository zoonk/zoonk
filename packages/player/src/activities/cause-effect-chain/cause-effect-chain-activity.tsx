"use client";

import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import {
  ACTIVITY_CARD_CLASS,
  ACTIVITY_PRESS_CLASS,
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { ARC_GUTTER, CauseEffectArcs } from "./cause-effect-arcs";
import { CauseEffectLinkList } from "./cause-effect-link-list";
import { type Link, compareLinks, hasLink, orderNodes, toggleLink } from "./cause-effect-links";
import { useCardCenters } from "./use-card-centers";

const learnerLinksSchema = z.array(z.object({ from: z.string(), to: z.string() }));
const causeIdSchema = z.string().nullable();

type CauseEffectProps = ActivityRendererProps<"causeEffectChain">;
type ChainNode = CauseEffectProps["content"]["fields"]["nodes"][number];

function NodeCard({
  cardRef,
  disabled,
  isCandidate,
  isCause,
  node,
  onCancel,
  onPress,
  yearLabel,
}: {
  cardRef: (element: HTMLElement | null) => void;
  disabled: boolean;
  isCandidate: boolean;
  isCause: boolean;
  node: ChainNode;
  onCancel: () => boolean;
  onPress: () => void;
  yearLabel: string | null;
}) {
  const t = useExtracted();

  return (
    <li ref={cardRef}>
      <button
        aria-pressed={isCause}
        className={cn(
          ACTIVITY_CARD_CLASS,
          ACTIVITY_PRESS_CLASS,
          "flex h-full w-full flex-col items-start gap-0.5 motion-safe:transition-colors",
          isCause && "border-viz-highlight ring-viz-highlight/30 ring-2",
          isCandidate && "hover:border-viz-highlight border-dashed",
          !disabled && !isCause && !isCandidate && "hover:bg-accent",
        )}
        disabled={disabled}
        onClick={onPress}
        onKeyDown={(event) => {
          if (event.key === "Escape" && onCancel()) {
            event.stopPropagation();
          }
        }}
        type="button"
      >
        {(yearLabel || isCause) && (
          <span className="text-muted-foreground flex gap-2 text-xs tabular-nums">
            {yearLabel}
            {isCause && <span className="text-viz-highlight font-semibold">{t("Cause")}</span>}
          </span>
        )}
        <span className="text-sm leading-snug font-medium">{node.label}</span>
      </button>
    </li>
  );
}

function removeRoomFor({
  isGuided,
  isLocked,
  isOwnChecked,
}: {
  isGuided: boolean;
  isLocked: boolean;
  isOwnChecked: boolean;
}): "can" | "held" | "none" {
  if (isOwnChecked) {
    return "held";
  }

  return isLocked || isGuided ? "none" : "can";
}

/** `null` shows the lesson's chain: when exploring, or when a checked screen's answer doesn't hold the learner's links (a choice check). */
function startingLinks({
  answer,
  phase,
}: Pick<CauseEffectProps, "answer" | "phase">): Link[] | null {
  if (answer?.kind === "links") {
    return answer.links;
  }

  return phase === "answering" ? [] : null;
}

export function CauseEffectChainActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: CauseEffectProps) {
  const t = useExtracted();
  const format = useFormatNumber();
  const { check, fields } = content;
  const nodes = orderNodes(fields.nodes);
  const order = nodes.map((node) => node.id);
  const isExploring = phase === "explore";

  const [learnerLinks, setLearnerLinks] = usePracticeState("learnerLinks", learnerLinksSchema, () =>
    startingLinks({ answer, phase }),
  );

  const isLessonChain = learnerLinks === null;
  const links = learnerLinks ?? fields.links;
  const [causeId, setCauseId] = usePracticeState<string | null>("causeId", causeIdSchema, null);
  const [notice, setNotice] = useState("");
  const [refusal, setRefusal] = useState("");
  const { centers, containerRef, register } = useCardCenters();
  const isChecked = phase === "checked";
  const isGuided = check.kind === "choice" && !isExploring;
  const isLocked = isChecked || isExploring;
  const labelOf = (id: string) => fields.nodes.find((node) => node.id === id)?.label ?? id;

  function update(next: Link[]) {
    setLearnerLinks(next);

    if (check.kind === "interaction") {
      onAnswerChange(next.length > 0 ? { kind: "links", links: next } : null);
    }
  }

  function linkTo(effectId: string, fromId: string) {
    const link = { from: fromId, to: effectId };
    const names = { cause: labelOf(fromId), effect: labelOf(effectId) };

    if (isGuided && !hasLink(fields.links, link)) {
      const message = t("{cause} didn’t lead straight to {effect} here. Try another link.", names);
      setNotice(message);
      setRefusal(message);
      return;
    }

    const isRemoving = hasLink(links, link) && !isGuided;
    update(isGuided && hasLink(links, link) ? links : toggleLink(links, link));

    setNotice(
      isRemoving
        ? t("Removed: {cause} led to {effect}.", names)
        : t("Linked: {cause} led to {effect}.", names),
    );
  }

  function handlePress(id: string) {
    setRefusal("");

    if (causeId === null) {
      setCauseId(id);
      setNotice(t("{cause} picked. Now pick what it led to.", { cause: labelOf(id) }));
      return;
    }

    setCauseId(null);

    if (causeId === id) {
      setNotice("");
      return;
    }

    linkTo(id, causeId);
  }

  const results =
    isChecked && !isGuided && !isLessonChain ? compareLinks(links, fields.links) : null;

  const arcs =
    results ??
    links.map((link) => ({
      ...link,
      state: isGuided && !isLessonChain ? ("correct" as const) : ("made" as const),
    }));

  // Links the learner drew keep their rows' size at a check: the arrows draw the ones missed, and
  // Explain says why each link holds.
  const removeRoom = removeRoomFor({ isGuided, isLocked, isOwnChecked: results !== null });

  return (
    <ActivityCanvas labelId={labelId}>
      {!isExploring && !isChecked && (
        <p aria-live="polite" className="sr-only">
          {notice || t("Pick a cause, then pick what it led to.")}
        </p>
      )}
      {!isLessonChain && check.kind === "interaction" && (
        <ActivityCanvasLabel className="self-end tabular-nums">
          {t("{count} of {total, plural, one {# link} other {# links}}", {
            count: format(links.length),
            total: fields.links.length,
          })}
        </ActivityCanvasLabel>
      )}

      <div className="relative" style={{ paddingLeft: ARC_GUTTER }}>
        <CauseEffectArcs centers={centers} links={arcs} order={order} />

        <ol
          aria-label={t("Causes and effects")}
          className="grid auto-rows-fr gap-2"
          ref={containerRef}
        >
          {nodes.map((node) => (
            <NodeCard
              cardRef={register(node.id)}
              disabled={isLocked}
              isCandidate={causeId !== null && causeId !== node.id}
              isCause={causeId === node.id}
              key={node.id}
              node={node}
              onCancel={() => {
                const hadCause = causeId !== null;
                setCauseId(null);
                setNotice("");
                setRefusal("");
                return hadCause;
              }}
              onPress={() => handlePress(node.id)}
              yearLabel={node.year === undefined ? null : format(node.year, { grouping: false })}
            />
          ))}
        </ol>
      </div>

      {/* The chain's rows share the cards' edge; the arrows keep the room before it. */}
      <div className="flex flex-col gap-3 empty:hidden" style={{ paddingLeft: ARC_GUTTER }}>
        <CauseEffectLinkList
          explanations={fields.links}
          isLessonChain={isLessonChain}
          labelOf={labelOf}
          links={arcs.filter((link) => link.state !== "missed")}
          onRemove={(link) => linkTo(link.to, link.from)}
          remove={removeRoom}
          showWhy={results === null && (isGuided || isLocked)}
        />
        {/* At the check the cards lock, so the refusal leaves and keeps its room. */}
        {refusal && (
          <p aria-hidden className={cn("text-muted-foreground text-sm", isChecked && "invisible")}>
            {refusal}
          </p>
        )}
      </div>

      <ActivityTextAlternative>
        {t("Causes and effects in time order: {nodes}.", {
          nodes: nodes.map((node) => node.label).join(", "),
        })}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
