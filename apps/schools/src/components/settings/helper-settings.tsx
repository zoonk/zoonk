"use client";

import { type HelperSettings as Settings } from "@zoonk/core/schools/safety/helper-settings";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { ArrowUpIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { changeHelpersAction } from "./safety-actions";

const FEWEST = 2;
const MOST = 8;
const MAX_PLACE = 80;
// oxlint-disable-next-line no-magic-numbers -- The waits a school picks from.
const MINUTES = [2, 5, 10, 15, 30, 60];

type Helper = Settings["helpers"][number];

function HelperRow({
  helper: { personId, place },
  name,
  number,
  onChange,
  onRemove,
  onUp,
}: {
  helper: Helper;
  name: string;
  number: number;
  onChange: (place: string) => void;
  onRemove: () => void;
  onUp?: () => void;
}) {
  const t = useExtracted();

  return (
    <li className="ring-border flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-inset">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="bg-muted flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs"
        >
          {number}
        </span>
        <span className="min-w-0 flex-1 text-base font-medium wrap-anywhere">{name}</span>
        {onUp && (
          <Button
            aria-label={t("Move {name} up", { name })}
            icon={<ArrowUpIcon aria-hidden="true" />}
            onClick={onUp}
            size="icon-bar"
            variant="ghost"
          />
        )}
        <Button
          aria-label={t("Remove {name}", { name })}
          icon={<XIcon aria-hidden="true" />}
          onClick={onRemove}
          size="icon-bar"
          variant="ghost"
        />
      </div>
      <Input
        aria-label={t("Where to find {name}", { name })}
        id={`place-${personId}`}
        maxLength={MAX_PLACE}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t({
          description: "Where a student finds this adult, such as a room.",
          message: "Where to find them",
        })}
        value={place}
      />
    </li>
  );
}

/** Who a student's "Need to talk?" reaches, in order, and how long each has before the next one hears. */
export function HelperSettings({ schoolId, settings }: { schoolId: string; settings: Settings }) {
  const t = useExtracted();
  const [addId, minutesId] = [useId(), useId()];
  const [helpers, setHelpers] = useState(settings.helpers);
  const [minutes, setMinutes] = useState(settings.minutes);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const nameOf = new Map(settings.staff.map(({ name, personId }) => [personId, name]));

  const others = settings.staff.filter(
    ({ personId }) => !helpers.some((helper) => helper.personId === personId),
  );

  const choices = [...new Set<number>([...MINUTES, minutes])].toSorted((a, b) => a - b);

  const save = () =>
    startSaving(async () => {
      const { data } = await safeAsync(() => changeHelpersAction({ helpers, minutes, schoolId }));
      setHasFailed(!data?.isSaved);

      if (data?.isSaved) {
        showSuccessToast(t("Saved"));
      }
    });

  const moveUp = (index: number) =>
    setHelpers((earlier) => {
      const moved = earlier[index];
      const rest = earlier.filter((_, place) => place !== index);
      return moved ? [...rest.slice(0, index - 1), moved, ...rest.slice(index - 1)] : earlier;
    });

  return (
    <div className="flex flex-col gap-7">
      <ol className="flex flex-col gap-3">
        {helpers.map((helper, index) => (
          <HelperRow
            helper={helper}
            key={helper.personId}
            name={nameOf.get(helper.personId) ?? ""}
            number={index + 1}
            onChange={(place) =>
              setHelpers((earlier) =>
                earlier.map((one) => (one.personId === helper.personId ? { ...one, place } : one)),
              )
            }
            onRemove={() =>
              setHelpers((earlier) => earlier.filter((one) => one.personId !== helper.personId))
            }
            onUp={index > 0 ? () => moveUp(index) : undefined}
          />
        ))}
      </ol>
      {others.length > 0 && helpers.length < MOST && (
        <NativeSelect
          aria-label={t("Add someone")}
          id={addId}
          onChange={({ target }) => {
            const personId = target.value;

            if (personId) {
              setHelpers((earlier) => [...earlier, { personId, place: "" }]);
            }
          }}
          value=""
        >
          <NativeSelectOption value="">{t("Add someone")}</NativeSelectOption>
          {others.map(({ name, personId }) => (
            <NativeSelectOption key={personId} value={personId}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium" htmlFor={minutesId}>
          {t({
            description:
              "How long the first adult has to answer a student before the next one is told.",
            message: "If nobody answers, tell the next one after",
          })}
        </label>
        <NativeSelect
          className="w-fit"
          id={minutesId}
          onChange={({ target }) => setMinutes(Number(target.value))}
          value={minutes}
        >
          {choices.map((count) => (
            <NativeSelectOption key={count} value={count}>
              {t("{count, plural, one {# minute} other {# minutes}}", { count })}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col items-start gap-2">
        <EnterButton
          busy={isSaving}
          disabled={helpers.length < FEWEST}
          enter="off"
          onClick={save}
          size="lg"
        >
          {t("Save")}
        </EnterButton>
        {helpers.length < FEWEST && (
          <p className="text-muted-foreground text-sm">
            {t("Name two people. Until then no student can sign in.")}
          </p>
        )}
        {hasFailed && <ChangeSaveError />}
      </div>
    </div>
  );
}
