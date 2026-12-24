"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type GradingGroup, type MarksPassing } from "./grading-view";
import { useGradingChange } from "./use-grading-change";

type SheetProps = { group: GradingGroup; onClose: () => void; yearId: string };

const PERCENT = 100;
const MOST_CARRIED = 10;
const USUAL_SHARE = 0.75;

type Attendance = "decides" | "none" | "watched";

function toAttendance(saved: GradingGroup["attendance"]): Attendance {
  if (!saved) {
    return "none";
  }

  return saved.decides ? "decides" : "watched";
}

/** The least attendance to pass, one somebody only watches, or that nobody counts it. */
export function AttendanceSheet({ group, onClose, title, yearId }: SheetProps & { title: string }) {
  const t = useExtracted();
  const shareId = useId();
  const saved = group.attendance;
  const savedShare = Math.round((saved?.share ?? USUAL_SHARE) * PERCENT);

  const { asking, pending, submit } = useGradingChange({
    grades: group.grades,
    onDone: onClose,
    yearId,
  });

  const [picked, setPicked] = useState(() => toAttendance(saved));
  const [typed, setTyped] = useState(String(savedShare));
  const value = Number(typed);
  // A place may ask for a part of a percent, which the box doesn't show and saving mustn't lose.
  const share = saved && value === savedShare ? saved.share : value / PERCENT;

  return (
    <FormSheet
      busy={pending}
      canSave={picked === "none" || (value > 0 && value <= PERCENT)}
      onClose={onClose}
      onSubmit={() =>
        submit({ attendance: picked === "none" ? null : { decides: picked === "decides", share } })
      }
      title={title}
    >
      <ChoiceRows
        choices={[
          { label: t("There’s a minimum to pass"), value: "decides" },
          { label: t("Watched, but nobody fails for it"), value: "watched" },
          { label: t("Nobody counts it"), value: "none" },
        ]}
        label={title}
        onChange={setPicked}
        value={picked}
      />
      <Field className={picked === "none" ? "invisible" : undefined}>
        <FieldLabel htmlFor={shareId}>{t("At least, in %")}</FieldLabel>
        <Input
          disabled={picked === "none"}
          id={shareId}
          inputMode="numeric"
          max={PERCENT}
          min={1}
          onChange={(event) => setTyped(event.target.value)}
          required
          type="number"
          value={typed}
        />
      </Field>
      {asking}
    </FormSheet>
  );
}

const RECOVERIES = ["better", "average", "latest"] as const;
type Recovery = (typeof RECOVERIES)[number] | "none";

/** What a year needs: which marks count, and what happens to a student who falls short. */
export function PassingSheet({ group, onClose, yearId }: SheetProps) {
  const t = useExtracted();
  const ids = { by: useId(), carry: useId(), recovery: useId() };

  const { asking, pending, submit } = useGradingChange({
    grades: group.grades,
    onDone: onClose,
    yearId,
  });

  const marks = group.passing?.kind === "marks" ? group.passing : null;
  const [kind, setKind] = useState<"always" | "marks">(marks ? "marks" : "always");
  const [by, setBy] = useState<MarksPassing["by"]>(marks?.by ?? "subject");
  const [carry, setCarry] = useState(String(marks?.carry ?? 0));
  const [council, setCouncil] = useState(marks?.council ?? false);
  const [recovery, setRecovery] = useState<Recovery>(marks?.recovery?.keep ?? "none");
  // Comments alone can't decide who passes.
  const canUseMarks = group.scale?.kind !== "comment";

  return (
    <FormSheet
      busy={pending}
      onClose={onClose}
      onSubmit={() =>
        submit({
          passing:
            kind === "always"
              ? { kind }
              : {
                  by,
                  carry: Number(carry),
                  council,
                  kind,
                  recovery: recovery === "none" ? null : recovery,
                },
        })
      }
      title={t("Who passes")}
    >
      {canUseMarks && (
        <ChoiceRows
          choices={[
            { label: t("Grades decide"), value: "marks" },
            { label: t("Everyone moves on"), value: "always" },
          ]}
          label={t("Who passes")}
          onChange={setKind}
          value={kind}
        />
      )}
      {kind === "marks" && canUseMarks && (
        <>
          <Field>
            <FieldLabel htmlFor={ids.by}>{t("They have to pass")}</FieldLabel>
            <NativeSelect
              className="w-full"
              id={ids.by}
              onChange={(event) =>
                setBy(
                  (["area", "subject", "year"] as const).find(
                    (one) => one === event.target.value,
                  ) ?? "subject",
                )
              }
              value={by}
            >
              <NativeSelectOption value="subject">{t("Every subject")}</NativeSelectOption>
              <NativeSelectOption value="area">
                {t({
                  description: "Groups of subjects, such as sciences, averaged together.",
                  message: "Every area",
                })}
              </NativeSelectOption>
              <NativeSelectOption value="year">{t("The year’s average")}</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor={ids.recovery}>{t("If they don’t, a second exam")}</FieldLabel>
            <NativeSelect
              className="w-full"
              id={ids.recovery}
              onChange={(event) =>
                setRecovery(RECOVERIES.find((one) => one === event.target.value) ?? "none")
              }
              value={recovery}
            >
              <NativeSelectOption value="none">{t("There isn’t one")}</NativeSelectOption>
              <NativeSelectOption value="better">{t("Counts when it’s better")}</NativeSelectOption>
              <NativeSelectOption value="average">
                {t("Is averaged with the grade")}
              </NativeSelectOption>
              <NativeSelectOption value="latest">{t("Takes the grade’s place")}</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor={ids.carry}>
              {t("Failed subjects they can take to the next grade")}
            </FieldLabel>
            <Input
              id={ids.carry}
              inputMode="numeric"
              max={MOST_CARRIED}
              min={0}
              onChange={(event) => setCarry(event.target.value)}
              required
              type="number"
              value={carry}
            />
          </Field>
          <SwitchSettingRow
            checked={council}
            label={t("Teachers can decide together")}
            onCheckedChange={setCouncil}
          />
        </>
      )}
      {asking}
    </FormSheet>
  );
}
