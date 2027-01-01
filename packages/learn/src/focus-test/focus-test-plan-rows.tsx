"use client";

import {
  type FocusTestFocus,
  type FocusTestLengthOffer,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { Badge } from "@zoonk/ui/components/badge";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { CrosshairIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIcon } from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { LearnLink } from "../learn-link";
import { type TestPressed } from "../placement-test/test-offer";
import { useTestFacts } from "../placement-test/use-test-facts";
import { useFocusTestLine, useFocusTestNames } from "./use-focus-test-texts";
import { useResultWords } from "./use-result-line";

function usePlanFocusChip() {
  const t = useExtracted();

  return function chip(focus: FocusTestFocus): string | null {
    switch (focus.state) {
      case "current":
        return t("{count, plural, one {This subject} other {These #}}", {
          count: focus.rows.length,
        });
      case "handPicked":
        return t({
          description: "Beside “Your plan's focus”: the focus is one the learner picked.",
          message: "Your choice",
        });
      case "declined":
        return t({
          description: "[subject] Beside “Your plan's focus”: the plan gives no subject more time.",
          message: "None",
        });
      case "proposed":
      case "suggested":
        return null;
      default:
        return focus.state satisfies never;
    }
  };
}

export function PlanFocusRow({
  changeFocusHref,
  focus,
}: {
  changeFocusHref: string;
  focus: FocusTestFocus;
}) {
  const t = useExtracted();
  const words = useResultWords();
  const chip = usePlanFocusChip()(focus);
  const line = words.line(focus.state);

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <CrosshairIcon />
        </ListRowIcon>
      }
      title={focus.currentSubjects?.length ? t("Change focus") : t("Your plan’s focus")}
      trailing={
        chip && (
          <Badge className="font-sans" variant="outline">
            {chip}
          </Badge>
        )
      }
    >
      <div className="flex flex-col gap-6">
        {line && <p className="text-muted-foreground">{line}</p>}
        {/* oxlint-disable-next-line zoonk/quiet-other-action -- A row's own action in the page, not the bar. */}
        <LearnLink
          className={buttonVariants({ className: "w-full", size: "xl", variant: "outline" })}
          href={changeFocusHref}
        >
          {t("Change focus")}
        </LearnLink>
      </div>
    </SheetRow>
  );
}

export function FullTestRow({
  offer,
  onContinueTest,
  pressed,
}: {
  offer: FocusTestLengthOffer;
  onContinueTest: () => void;
  pressed: TestPressed;
}) {
  const t = useExtracted();
  const facts = useTestFacts();
  const line = useFocusTestLine();
  const names = useFocusTestNames();

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <TimerIcon />
        </ListRowIcon>
      }
      title={names.wholeCourse}
      trailing={facts.about(offer.minutes)}
    >
      <p className="text-muted-foreground mb-4">{line.full}</p>
      {/* oxlint-disable-next-line zoonk/quiet-other-action -- A row's own action in the page, not the bar. */}
      <Button
        busy={pressed === "other"}
        className="w-full"
        disabled={pressed === "main"}
        onClick={onContinueTest}
        size="xl"
        variant="outline"
      >
        {t({
          description: "[start-button] Button that starts a learning activity.",
          message: "Start",
        })}
      </Button>
    </SheetRow>
  );
}
