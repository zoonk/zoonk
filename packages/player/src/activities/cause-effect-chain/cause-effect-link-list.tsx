"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowRight, Check, CircleDashed, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_CARD_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { type Link, type LinkResult, sameLink } from "./cause-effect-links";

type ListedLink = Link & { state: LinkResult["state"] | "made" };

function StateIcon({ state }: { state: ListedLink["state"] }) {
  if (state === "correct") {
    return <Check aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />;
  }

  if (state === "incorrect") {
    return <X aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />;
  }

  return state === "missed" ? (
    <CircleDashed aria-hidden="true" className="text-success-text mt-0.5 size-4 shrink-0" />
  ) : null;
}

function useStateLabel() {
  const t = useExtracted();

  return function stateLabel(state: ListedLink["state"]) {
    if (state === "incorrect") {
      return t({
        description: "Marks a cause-and-effect link the learner made that isn't part of the story.",
        message: "Not a link in this story",
      });
    }

    return state === "missed" ? t("Missed link") : null;
  };
}

/**
 * `remove` is `held` once a learner's own links are checked: the button's room stays, with the
 * link's mark in it, so no row changes size.
 */
export function CauseEffectLinkList({
  explanations,
  isLessonChain,
  labelOf,
  links,
  onRemove,
  remove,
  showWhy,
}: {
  explanations: readonly (Link & { why: string })[];
  isLessonChain: boolean;
  labelOf: (id: string) => string;
  links: readonly ListedLink[];
  onRemove: (link: Link) => void;
  remove: "can" | "held" | "none";
  showWhy: boolean;
}) {
  const t = useExtracted();
  const stateLabel = useStateLabel();

  if (links.length === 0) {
    return null;
  }

  return (
    <ul
      aria-label={
        isLessonChain
          ? t({
              description:
                "Names the list of an explained cause-and-effect chain's links, which the lesson drew.",
              message: "How they connect",
            })
          : t("Your links")
      }
      className="grid gap-2"
      data-slot="cause-effect-links"
    >
      {links.map((link) => {
        const why = explanations.find((item) => sameLink(item, link))?.why;
        const note = stateLabel(link.state);

        return (
          <li
            className={cn(
              ACTIVITY_CARD_CLASS,
              "flex items-start gap-2 text-sm",
              link.state === "correct" && cn(ACTIVITY_LINE_CLASS.right, "bg-success/10"),
              link.state === "incorrect" && cn(ACTIVITY_LINE_CLASS.wrong, "bg-destructive/10"),
              link.state === "missed" && "border-dashed",
            )}
            key={`${link.from}-${link.to}`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="flex flex-wrap items-center gap-x-1.5 font-medium">
                <span>{labelOf(link.from)}</span>
                <span className="flex min-w-0 items-center gap-x-1.5">
                  <ArrowRight
                    aria-label={t("led to")}
                    className="text-muted-foreground size-3.5 shrink-0 rtl:-scale-x-100"
                    role="img"
                  />
                  <span>{labelOf(link.to)}</span>
                </span>
              </p>

              {note && (
                <p className={remove === "held" ? "sr-only" : "text-muted-foreground text-xs"}>
                  {note}
                </p>
              )}

              {showWhy && why && link.state !== "incorrect" && (
                <p className="text-muted-foreground leading-relaxed">
                  <LessonRichText text={why} />
                </p>
              )}
            </div>

            {remove === "none" ? (
              <StateIcon state={link.state} />
            ) : (
              <span className="relative -my-1 flex shrink-0">
                <Button
                  aria-label={t("Remove the link from {cause} to {effect}", {
                    cause: labelOf(link.from),
                    effect: labelOf(link.to),
                  })}
                  className={cn("text-muted-foreground", remove === "held" && "invisible")}
                  edge="end"
                  onClick={() => onRemove(link)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <X aria-hidden="true" />
                </Button>

                {remove === "held" && (
                  <span className="in-data-arrives:[&_svg]:animate-draw absolute inset-0 flex items-center justify-end [&_svg]:mt-0">
                    <StateIcon state={link.state} />
                  </span>
                )}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
