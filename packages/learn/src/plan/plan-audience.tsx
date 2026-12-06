import {
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { BriefcaseIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { type LessonAudience, useAudienceNames } from "../_components/audience-mark";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import { ChoiceList } from "../onboarding/choice-list";
import { useAudienceText } from "../plan-diff/use-change-consequence";
import { useAudienceSwitchWords } from "./audience-words";
import { PlanChangeDialog } from "./plan-change-dialog";
import { type PlanAudience, usePlanScreen } from "./plan-context";
import { useRebuildWords } from "./plan-rebuild-notice";

/** The section's title, which Plan's row also opens it by. */
export function useAudienceSectionTitle(): string {
  const t = useExtracted();

  return t({
    description:
      "Title of a choice between lessons written for someone who works in the goal's field or for someone new to it",
    message: "Who your lessons are for",
  });
}

function ChangeAudienceDialog({
  asking,
  onCancel,
  onConfirm,
  saving,
}: {
  asking: { audience: LessonAudience; open: boolean } | null;
  onCancel: () => void;
  onConfirm: () => void;
  saving: boolean;
}) {
  const t = useExtracted();
  const words = useAudienceSwitchWords();
  const audienceText = useAudienceText();
  const after = asking?.audience ?? "practitioner";

  return (
    <PlanChangeDialog
      confirmLabel={t("Change my plan")}
      onCancel={onCancel}
      onConfirm={onConfirm}
      open={asking?.open ?? false}
      saving={saving}
    >
      <AlertDialogHeader>
        <AlertDialogTitle>{words.question(after)}</AlertDialogTitle>
        <AlertDialogDescription>
          {audienceText({ after, before: after === "practitioner" ? "general" : "practitioner" })}
        </AlertDialogDescription>
      </AlertDialogHeader>
    </PlanChangeDialog>
  );
}

function RetryRebuild({ onRetry }: { onRetry: () => Promise<boolean> }) {
  const t = useExtracted();
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();

  const retry = () => {
    startRetry(async () => {
      const { data: started } = await safeAsync(onRetry);

      startRetry(() => {
        if (!started) {
          saveFailed();
        }
      });
    });
  };

  return (
    <form action={retry} className="contents">
      <Button
        busy={retrying}
        className="self-start"
        icon={<RotateCcwIcon aria-hidden="true" />}
        size="sm"
        type="submit"
        variant="outline"
      >
        {t("Try again")}
      </Button>
    </form>
  );
}

/**
 * Under the pick, what it promises; while its lessons are written, or after writing them stopped,
 * how that's going instead, since the promise isn't true yet.
 */
function usePickedLine(audience: PlanAudience | null | undefined) {
  const words = useRebuildWords();

  if (audience?.switching && audience.rebuild === "preparing") {
    return (
      <span className="flex items-center gap-1.5">
        <Spinner className="size-3" />
        {words.preparing.title}
      </span>
    );
  }

  if (audience?.switching && audience.rebuild === "failed") {
    return words.failed.title;
  }

  return null;
}

export function PlanAudienceChoice() {
  const t = useExtracted();
  const labelId = useId();
  const title = useAudienceSectionTitle();
  const audience = usePlanScreen().goal.audience;
  // The pick stays after the question closes, so its words hold still while it leaves.
  const [asking, setAsking] = useState<{ audience: LessonAudience; open: boolean } | null>(null);
  const [saving, startSaving] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const pickedLine = usePickedLine(audience);

  if (!audience) {
    return null;
  }

  const shown = audience.switching ?? audience.built;

  const confirm = () => {
    if (!asking) {
      return;
    }

    const picked = asking.audience;

    startSaving(async () => {
      const { data: saved } = await safeAsync(() => audience.onChange(picked));

      startSaving(() => {
        setAsking({ audience: picked, open: false });

        if (!saved) {
          saveFailed();
        }
      });
    });
  };

  const describe = (value: LessonAudience, promise: string) =>
    value === shown && pickedLine ? pickedLine : promise;

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <h3 className="text-sm font-medium" id={labelId}>
        {title}
      </h3>

      <ChoiceList
        choices={[
          {
            description: describe(
              "practitioner",
              t({
                description: "Under the choice of working in the goal's field",
                message: "Lessons use the field's terms and cases",
              }),
            ),
            label: t({
              description:
                "A choice about the learner's background: they work in the field of the subject they're learning, such as a doctor learning about a disease.",
              message: "I work in this field",
            }),
            value: "practitioner",
          },
          {
            description: describe(
              "general",
              t({
                description: "Under the choice of being new to the goal's field",
                message: "Lessons explain the field's terms as they come up",
              }),
            ),
            label: t({
              description:
                "A choice about the learner's background: they don't work in the field of the subject they're learning.",
              message: "I'm new to this field",
            }),
            value: "general",
          },
        ]}
        label={title}
        numberKeys={false}
        onChange={(picked) => {
          if (picked !== shown) {
            setAsking({ audience: picked, open: true });
          }
        }}
        readOnly={saving}
        value={shown}
      />

      {audience.switching && audience.rebuild === "failed" && (
        <RetryRebuild onRetry={audience.onRetry} />
      )}

      <ChangeAudienceDialog
        asking={asking}
        onCancel={() => setAsking((current) => current && { ...current, open: false })}
        onConfirm={confirm}
        saving={saving}
      />
    </section>
  );
}

/**
 * Lessons written for professionals, as a row on the Plan that opens the choice: a wrong call costs
 * the whole plan, so it's in sight where the plan is. Lessons for everyone are the default and say
 * nothing.
 */
export function PlanAudienceRow({ onOpen }: { onOpen: () => void }) {
  const names = useAudienceNames();
  const audience = usePlanScreen().goal.audience;

  if (audience?.built !== "practitioner") {
    return null;
  }

  return (
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      <ListRowLeading>
        {/* The briefcase's ink sits high in its box; a pixel down levels it with the label. */}
        <ListRowIcon className="translate-y-px">
          <BriefcaseIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{names.practitioner}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}
