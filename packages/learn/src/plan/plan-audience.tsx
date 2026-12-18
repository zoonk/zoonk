import {
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { BriefcaseIcon } from "lucide-react";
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
import { PageSectionTitle } from "../_components/page";
import { useChangeSaveFailed } from "../_components/save-error";
import { usePageVisit } from "../_utils/use-page-visit";
import { useHearMissions } from "../missions/mission-done-context";
import { ChoiceList } from "../onboarding/choice-list";
import { useAudienceText } from "../plan-diff/use-audience-text";
import { useAudienceSwitchWords } from "./audience-words";
import { PlanChangeDialog } from "./plan-change-dialog";
import { usePlanScreen } from "./plan-context";
import {
  StoppedRebuildAction,
  StoppedRebuildMark,
  isStoppedRebuild,
  useRebuildWords,
} from "./plan-rebuild-notice";

/** The section's title, which Plan's row also opens it by. */
function useAudienceSectionTitle(): string {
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

/**
 * Under the pick, what it promises; while its lessons are written, or after writing them stopped,
 * how that's going instead, with Today's and Plan's mark for it, since the promise isn't true yet.
 */
function usePickedLine() {
  const words = useRebuildWords();
  const { audience, rebuild: owed } = usePlanScreen().goal;
  const rebuild = owed?.state ?? "none";

  if (audience?.switching && rebuild === "preparing") {
    return (
      <span className="flex items-center gap-1.5">
        <Spinner className="size-3" />
        {words.preparing.title}
      </span>
    );
  }

  if (audience?.switching && isStoppedRebuild(rebuild)) {
    return (
      <span className="flex items-center gap-1.5">
        <StoppedRebuildMark className="size-3 shrink-0" rebuild={rebuild} />
        {words[rebuild].title}
      </span>
    );
  }

  return null;
}

export function usePlanAudienceChoice(open: boolean) {
  const { isCurrent, visit } = usePageVisit(open);
  const { audience, rebuild } = usePlanScreen().goal;

  const [request, setRequest] = useState<{
    audience: LessonAudience;
    open: boolean;
    visit: number;
  } | null>(null);

  const hear = useHearMissions();
  const [saving, startSaving] = useTransition();
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();
  const asking = request?.visit === visit ? request : null;

  const cancel = () => setRequest((current) => current && { ...current, open: false });

  const confirm = () => {
    if (!audience || !asking) {
      return;
    }

    const picked = asking.audience;

    startSaving(async () => {
      const { data: saved } = await safeAsync(() =>
        untilNavigation(hear(audience.onChange(picked))),
      );

      if (saved === LEFT) {
        return;
      }

      if (isCurrent(visit)) {
        startSaving(() => {
          cancel();

          if (saved === null) {
            saveFailed();
          }
        });
      }
    });
  };

  const retry = () => {
    if (!rebuild) {
      return;
    }

    startRetry(async () => {
      const { data: started } = await safeAsync(() => untilNavigation(rebuild.onRetry()));

      if (started === LEFT) {
        return;
      }

      if (!started && isCurrent(visit)) {
        saveFailed();
      }
    });
  };

  return {
    asking: asking && { ...asking, open: open && asking.open },
    cancel,
    confirm,
    pick: (picked: LessonAudience) => setRequest({ audience: picked, open: true, visit }),
    retry,
    retrying,
    saving,
  };
}

export function PlanAudienceChoice({
  asking,
  cancel,
  confirm,
  pick,
  retry,
  retrying,
  saving,
}: ReturnType<typeof usePlanAudienceChoice>) {
  const t = useExtracted();
  const labelId = useId();
  const names = useAudienceNames();
  const title = useAudienceSectionTitle();
  const { audience, rebuild: owed } = usePlanScreen().goal;
  const rebuild = owed?.state ?? "none";
  const pickedLine = usePickedLine();

  if (!audience) {
    return null;
  }

  const shown = audience.switching ?? audience.built;

  const describe = (value: LessonAudience, promise: string) =>
    value === shown && pickedLine ? pickedLine : promise;

  const retryButton =
    audience.switching && isStoppedRebuild(rebuild) ? (
      <StoppedRebuildAction onRetry={retry} rebuild={rebuild} retrying={retrying} />
    ) : undefined;

  return (
    <section aria-labelledby={labelId} className="flex flex-col gap-2">
      <PageSectionTitle id={labelId}>{title}</PageSectionTitle>

      <ChoiceList
        choices={[
          {
            attached: shown === "practitioner" ? retryButton : undefined,
            description: describe(
              "practitioner",
              t({
                description: "Under the choice of working in the goal's field",
                message: "Lessons use the field’s terms and cases",
              }),
            ),
            label: names.practitioner,
            value: "practitioner",
          },
          {
            attached: shown === "general" ? retryButton : undefined,
            description: describe(
              "general",
              t({
                description: "Under the choice of being new to the goal's field",
                message: "Lessons explain the field’s terms as they come up",
              }),
            ),
            label: names.general,
            value: "general",
          },
        ]}
        label={title}
        numberKeys={false}
        onChange={(picked) => {
          if (picked !== shown) {
            pick(picked);
          }
        }}
        readOnly={saving}
        value={shown}
      />

      <ChangeAudienceDialog asking={asking} onCancel={cancel} onConfirm={confirm} saving={saving} />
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
  const { goal, plan } = usePlanScreen();

  if (goal.audience?.built !== "practitioner" || plan.state === "finished") {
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
