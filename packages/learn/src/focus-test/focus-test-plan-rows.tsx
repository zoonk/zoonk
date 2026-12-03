"use client";

import {
  type FocusTestFocus,
  type FocusTestView,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { Badge } from "@zoonk/ui/components/badge";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Switch } from "@zoonk/ui/components/switch";
import { ListPlusIcon, TargetIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { ListGroup, ListRowIcon } from "../_components/list-group";
import { ChangeSaveError } from "../_components/save-error";
import { SettingRow } from "../_components/setting-rows";
import { SheetRow } from "../_components/sheet-row";
import { LearnLink } from "../learn-link";
import { type TestPressed } from "../placement-test/test-offer";
import { type FocusTestPlanActions } from "./focus-test-proposal";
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
          description: "Beside “Your plan's focus”: the plan gives no subject more time.",
          message: "None",
        });
      case "ifTimeShort":
      case "proposed":
      case "suggested":
        return null;
      default:
        return focus.state satisfies never;
    }
  };
}

export function PlanFocusRow({
  focus,
  plan,
}: {
  focus: FocusTestFocus;
  plan: FocusTestPlanActions;
}) {
  const t = useExtracted();
  const words = useResultWords();
  const chip = usePlanFocusChip()(focus);
  const line = words.line(focus.state);

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <TargetIcon />
        </ListRowIcon>
      }
      title={t("Your plan's focus")}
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
        <LearnLink
          className={buttonVariants({ className: "w-full", size: "xl", variant: "outline" })}
          href={plan.changeFocusHref}
        >
          {t("Change focus")}
        </LearnLink>
      </div>
    </SheetRow>
  );
}

function SessionQuestionsSwitch({
  focusTest,
  plan,
}: {
  focusTest: FocusTestView;
  plan: FocusTestPlanActions;
}) {
  const t = useExtracted();
  const labelId = useId();
  const noteId = useId();
  const [sessionQuestions, setSessionQuestions] = useState(focusTest.sessionQuestions);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const setAsking = (asking: boolean) => {
    const before = sessionQuestions;
    const next = asking ? "on" : "paused";
    setSessionQuestions(next);

    startTransition(async () => {
      const saved = await plan.setSessionQuestions(next).catch(() => null);
      setFailed(!saved);
      setSessionQuestions(saved?.sessionQuestions ?? before);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <ListGroup>
        <SettingRow
          description={t("During your first week")}
          descriptionId={noteId}
          label={
            <span className="font-normal" id={labelId}>
              {t({
                description:
                  "Label of an on/off switch on the Focus test's result: the test's questions keep coming, a few at a time, in the learner's lessons.",
                message: "Ask a few more questions as I study",
              })}
            </span>
          }
        >
          <Switch
            aria-busy={isPending || undefined}
            aria-describedby={noteId}
            aria-labelledby={labelId}
            checked={sessionQuestions !== "paused"}
            onCheckedChange={setAsking}
            readOnly={isPending}
          />
        </SettingRow>
      </ListGroup>
      {failed && <ChangeSaveError />}
    </div>
  );
}

export function MoreQuestionsRow({
  focusTest,
  onContinueTest,
  plan,
  pressed,
  sitsNow,
}: {
  focusTest: FocusTestView;
  onContinueTest: () => void;
  plan: FocusTestPlanActions;
  pressed: TestPressed;
  sitsNow: boolean;
}) {
  const t = useExtracted();
  const asks = focusTest.sessionQuestions !== "off";
  const questions = focusTest.offer?.questions ?? 0;

  if (!asks && !sitsNow) {
    return null;
  }

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <ListPlusIcon />
        </ListRowIcon>
      }
      title={t("More questions")}
      trailing={sitsNow && questions > 0 ? String(questions) : null}
    >
      <div className="flex flex-col gap-6">
        {asks && <SessionQuestionsSwitch focusTest={focusTest} plan={plan} />}
        {sitsNow && (
          <Button
            busy={pressed === "other"}
            className="w-full"
            disabled={pressed === "main"}
            onClick={onContinueTest}
            size="xl"
            variant="outline"
          >
            {t({
              description:
                "Button on the Focus test's result: continues the test with more questions.",
              message: "Answer more questions",
            })}
          </Button>
        )}
      </div>
    </SheetRow>
  );
}
