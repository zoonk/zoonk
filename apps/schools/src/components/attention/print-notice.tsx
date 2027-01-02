"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { Notice } from "@zoonk/print/documents/notice";
import { PrintNow } from "@zoonk/print/print-now";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { fillSlot } from "@zoonk/utils/locale";
import { getPaper } from "@zoonk/utils/paper-size";
import { type AbsenceNotice } from "./talk-actions";

/** The letter in the school's own language, whatever the reader's. */
export function PrintNotice({ notice, onDone }: { notice: AbsenceNotice; onDone: () => void }) {
  const { absences, adults, attendance, birthDate, counted, done, grade, language, today } = notice;

  const say = (name: AbsenceNotice["title"]) => readName({ language, languages: [language], name });

  const sayDay = (isoDate: string) =>
    formatIsoDate({ isoDate, locale: language, role: "sentence", today: "", year: "always" });

  const percent = new Intl.NumberFormat(language, { maximumFractionDigits: 1, style: "percent" });

  return (
    <PrintNow onDone={onDone}>
      <Notice
        details={[birthDate && sayDay(birthDate), grade && say(grade), notice.className].flatMap(
          (detail) => detail || [],
        )}
        facts={[
          { label: absences.label, value: absences.value.toLocaleString(language) },
          ...(attendance.value === null
            ? []
            : [{ label: attendance.label, value: percent.format(attendance.value) }]),
          ...(counted
            ? [
                {
                  label: fillSlot(
                    fillSlot(say(counted.label), "{from}", sayDay(counted.from)),
                    "{to}",
                    sayDay(counted.to),
                  ),
                  value: counted.days.toLocaleString(language),
                },
              ]
            : []),
        ]}
        id="notice"
        lang={language}
        law={notice.law}
        paper={getPaper(notice.place)}
        school={{ name: notice.schoolName }}
        sections={[
          { lines: adults.names, title: adults.label },
          { lines: done.steps, title: say(done.label) },
        ]}
        signs={`${notice.signs} · ${sayDay(today)}`}
        student={notice.name}
        title={say(notice.title)}
        to={say(notice.to)}
      />
    </PrintNow>
  );
}
