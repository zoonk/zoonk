"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useChange } from "@/lib/use-change";
import { addDaysAction, removeDaysAction } from "@/lib/year-actions";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type OwnDay, type YearView } from "./year-view";

const MAX_TITLE = 80;
const WHOLE_SCHOOL = "";

function AddDaysSheet({ onClose, year }: { onClose: () => void; year: YearView }) {
  const t = useExtracted();
  const ids = { from: useId(), reach: useId(), title: useId(), to: useId() };
  const { change, pending } = useChange();
  const [kind, setKind] = useState<OwnDay["kind"]>("no-class");
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reach, setReach] = useState(WHOLE_SCHOOL);
  // One day until someone says it lasted longer.
  const last = to && to >= from ? to : from;

  function save() {
    change(
      () =>
        addDaysAction({
          for: reach ? [reach] : undefined,
          from,
          kind,
          title: title.trim() || undefined,
          to: last,
          yearId: year.id,
        }),
      {
        onDone: ({ days }) => {
          onClose();

          showSuccessToast(
            t("{days, plural, one {Day added} other {# days added}}", { days: days.length }),
            {
              label: t("Undo"),
              onClick: () => change(() => removeDaysAction({ days, yearId: year.id })),
            },
          );
        },
        why: { outsideYear: t("That day isn’t in this school year.") },
      },
    );
  }

  return (
    <FormSheet
      action={t({
        description: "Saves a day someone is adding to the school year.",
        message: "Add",
      })}
      busy={pending}
      canSave={from !== ""}
      onClose={onClose}
      onSubmit={save}
      title={t("Add a day")}
    >
      <ChoiceRows
        choices={[
          { label: t("No class"), value: "no-class" },
          { label: t("Class to make up for a lost day"), value: "make-up" },
          { label: t("Event, with class as usual"), value: "event" },
        ]}
        label={t("What kind of day is it?")}
        onChange={setKind}
        value={kind}
      />
      <Field>
        <FieldLabel htmlFor={ids.title}>
          {t({
            description: "Why a school has no class on a day, or what's happening.",
            message: "What is it?",
          })}
        </FieldLabel>
        <Input
          autoComplete="off"
          id={ids.title}
          maxLength={MAX_TITLE}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={kind === "event" ? t("Science fair") : t("Storm")}
          value={title}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={ids.from}>
            {t({ description: "The first of the days being added.", message: "First day" })}
          </FieldLabel>
          <Input
            id={ids.from}
            max={kind === "make-up" ? undefined : year.ends}
            min={year.starts}
            onChange={(event) => setFrom(event.target.value)}
            required
            type="date"
            value={from}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={ids.to}>
            {t({ description: "The last of the days being added.", message: "Last day" })}
          </FieldLabel>
          <Input
            id={ids.to}
            min={from || year.starts}
            onChange={(event) => setTo(event.target.value)}
            type="date"
            value={last}
          />
        </Field>
      </div>
      {year.stages.length > 1 && (
        <Field>
          <FieldLabel htmlFor={ids.reach}>{t("Who it’s for")}</FieldLabel>
          <NativeSelect
            className="w-full"
            id={ids.reach}
            onChange={(event) => setReach(event.target.value)}
            value={reach}
          >
            <NativeSelectOption value={WHOLE_SCHOOL}>{t("The whole school")}</NativeSelectOption>
            {year.stages.map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
    </FormSheet>
  );
}

export function AddDays({ year }: { year: YearView }) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setOpen(true)}
        size="bar"
        variant="outline"
      >
        {t("Add a day")}
      </Button>
      {open && <AddDaysSheet onClose={() => setOpen(false)} year={year} />}
    </>
  );
}
