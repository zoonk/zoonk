"use client";
import { ON_COVER_CLASS } from "@/components/look/school-cover";
import { useChange } from "@/lib/use-change";
import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { minutesAction } from "./actions";

const DEFAULT_MINUTES = 20;
const AMOUNTS = [10, DEFAULT_MINUTES, 30];

export function WeeklyAmount({
  classSubjectId,
  report,
}: {
  classSubjectId: string;
  report: LanguageWeeks;
}) {
  const t = useExtracted();
  const format = useFormatIsoDate();
  const router = useRouter();
  const { pending, change } = useChange();
  const [edit, setEdit] = useState(false);
  const [other, setOther] = useState(false);
  const [selection, setSelection] = useState<string[]>();
  const [week] = report.weeks;

  if (!week) {
    return null;
  }

  const { enrollmentIds, from, minutes } = report.rule ?? {
    enrollmentIds: [],
    from: week.from,
    minutes: 0,
  };

  const picked = selection ?? enrollmentIds;
  const scheduled = from > week.from;

  const date = format(report.starts);

  const next = report.starts > week.from ? t("From {date}", { date }) : null;

  function close() {
    setEdit(false);
    setOther(false);
    setSelection(undefined);
  }

  function save(value: number) {
    change(
      () => minutesAction({ classSubjectId, enrollmentIds: value ? picked : [], minutes: value }),
      {
        onDone: () => {
          close();
          router.refresh();
        },
      },
    );
  }

  const label =
    minutes > 0 ? t("{minutes} minutes a week", { minutes: String(minutes) }) : t("No weekly goal");

  if (!report.canTeach) {
    return <span>{label}</span>;
  }

  if (!edit && (minutes > 0 || scheduled)) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className={ON_COVER_CLASS} onClick={() => setEdit(true)}>
          {label}
          <ChevronDownIcon aria-hidden="true" />
        </Button>
        {scheduled && <span>{next}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {AMOUNTS.map((value) => (
          <Button
            busy={pending}
            key={value}
            className={ON_COVER_CLASS}
            variant="outline"
            onClick={() => save(value)}
          >
            {t("{minutes} min", { minutes: String(value) })}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => setOther(!other)}>
          {t("Other")}
        </Button>
      </div>
      {!other && picked.length > 0 && (
        <span>{t("{count} students", { count: String(picked.length) })}</span>
      )}
      {next && <span className="text-sm">{next}</span>}
      {other && (
        <form className="flex flex-col gap-3" action={(data) => save(Number(data.get("minutes")))}>
          <Input
            type="number"
            min={1}
            max={300}
            required
            name="minutes"
            defaultValue={minutes || report.suggest}
            aria-label={t("Minutes a week")}
          />
          <details>
            <summary>
              {picked.length > 0
                ? t("{count} students", { count: String(picked.length) })
                : t("Everyone")}
            </summary>
            {week.students.map(({ enrollmentId, name }) => (
              <label className="flex items-center gap-2 py-2" key={enrollmentId}>
                <input
                  type="checkbox"
                  checked={picked.includes(enrollmentId)}
                  onChange={(event) =>
                    setSelection(
                      event.target.checked
                        ? [...picked, enrollmentId]
                        : picked.filter((id) => id !== enrollmentId),
                    )
                  }
                />
                {name.full}
              </label>
            ))}
          </details>
          <Button type="submit" busy={pending}>
            {t("Save")}
          </Button>
        </form>
      )}
      {edit && (
        <div>
          <Button variant="ghost" onClick={() => save(0)}>
            {t("Stop")}
          </Button>
          <Button variant="ghost" onClick={close}>
            {t("Cancel")}
          </Button>
        </div>
      )}
    </div>
  );
}
