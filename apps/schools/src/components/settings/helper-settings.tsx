"use client";

import { useSettingChange } from "@/lib/use-setting-change";
import { type HelperSettings as Settings } from "@zoonk/core/schools/safety/helper-settings";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { ArrowUpIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState } from "react";
import { changeHelpersAction } from "./safety-actions";
import { TypedSetting } from "./typed-setting";

const FEWEST = 2;
const MOST = 8;
const MAX_PLACE = 80;
// oxlint-disable-next-line no-magic-numbers -- The waits a school picks from.
const MINUTES = [2, 5, 10, 15, 30, 60];

type Helper = Settings["helpers"][number];

function HelperRow({
  busy,
  name,
  number,
  onChange,
  onRemove,
  onUp,
  place,
}: {
  busy: boolean;
  name: string;
  number: number;
  onChange: (place: string) => void;
  /** Left out while there are only as many as a school needs. */
  onRemove?: () => void;
  onUp?: () => void;
  place: string;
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
          disabled={!onRemove}
          edge="end"
          icon={<XIcon aria-hidden="true" />}
          onClick={onRemove}
          size="icon-bar"
          variant="ghost"
        />
      </div>
      <TypedSetting
        aria-label={t("Where to find {name}", { name })}
        busy={busy}
        maxLength={MAX_PLACE}
        onSave={onChange}
        placeholder={t({
          description: "Where a student finds this adult, such as a room.",
          message: "Where to find them",
        })}
        saved={place}
      />
    </li>
  );
}

/** Who a student's "Need to talk?" reaches, in order, and how long each has before the next one hears. */
export function HelperSettings({ schoolId, settings }: { schoolId: string; settings: Settings }) {
  const t = useExtracted();
  const { change } = useSettingChange();
  const { change: changePlace, pending } = useSettingChange();
  const [saved, show] = useOptimistic({ helpers: settings.helpers, minutes: settings.minutes });
  // Fewer than a school needs can't be saved, so the first one named waits here for the second.
  const [waiting, setWaiting] = useState(settings.helpers);
  const hasEnough = saved.helpers.length >= FEWEST;
  const helpers = hasEnough ? saved.helpers : waiting;
  const { minutes } = saved;
  const nameOf = new Map(settings.staff.map(({ name, personId }) => [personId, name]));

  const others = settings.staff.filter(
    ({ personId }) => !helpers.some((helper) => helper.personId === personId),
  );

  const choices = [...new Set<number>([...MINUTES, minutes])].toSorted((a, b) => a - b);

  const toWords = (count: number) =>
    t("{count, plural, one {# minute} other {# minutes}}", { count });

  function save(next: { helpers?: Helper[]; minutes?: number }, send = change) {
    const all = { helpers, minutes, ...next };

    if (all.helpers.length < FEWEST) {
      setWaiting(all.helpers);
      return;
    }

    send(() => changeHelpersAction({ ...all, schoolId }), { show: () => show(all) });
  }

  const moveUp = (index: number) => {
    const rest = helpers.filter((_, place) => place !== index);

    save({
      helpers: [
        ...rest.slice(0, index - 1),
        ...helpers.slice(index, index + 1),
        ...rest.slice(index - 1),
      ],
    });
  };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <ol className="flex flex-col gap-3 empty:hidden">
          {helpers.map(({ personId, place }, index) => (
            <HelperRow
              busy={pending}
              key={personId}
              name={nameOf.get(personId) ?? ""}
              number={index + 1}
              onChange={(typed) =>
                save(
                  {
                    helpers: helpers.map((one) =>
                      one.personId === personId ? { ...one, place: typed } : one,
                    ),
                  },
                  changePlace,
                )
              }
              onRemove={
                !hasEnough || helpers.length > FEWEST
                  ? () => save({ helpers: helpers.filter((one) => one.personId !== personId) })
                  : undefined
              }
              onUp={index > 0 ? () => moveUp(index) : undefined}
              place={place}
            />
          ))}
        </ol>
        {!hasEnough && (
          <p className="text-muted-foreground text-sm">
            {t("Name two people. Until then no student can log in.")}
          </p>
        )}
        {others.length > 0 && helpers.length < MOST && (
          <NativeSelect
            aria-label={t("Add someone")}
            onChange={({ target: { value: personId } }) => {
              if (personId) {
                save({ helpers: [...helpers, { personId, place: "" }] });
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
      </div>
      {hasEnough && (
        <ListGroup>
          <SelectRow
            label={t({
              description:
                "How long the first adult has to answer a student before the next one is told.",
              message: "If nobody answers, tell the next one after",
            })}
            onChange={(next) => save({ minutes: Number(next) })}
            shown={toWords(minutes)}
            value={String(minutes)}
          >
            {choices.map((count) => (
              <option key={count} value={count}>
                {toWords(count)}
              </option>
            ))}
          </SelectRow>
        </ListGroup>
      )}
    </div>
  );
}
