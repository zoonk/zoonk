import "server-only";
import { askSchoolNow } from "../access/run-school-capability";
import { addUp } from "./add-up";
import { type AttendancePart, countAttendanceBy } from "./count-attendance-by";
import { type Counted, type QueryContext } from "./query-answer";
import { findPoint, hideFew, inOrder, nameKey } from "./query-parts";
import { type Period, getCompared, getPeriod } from "./query-period";
import { asksOfChange, readChange } from "./read-change";

/** Fewer days than these are no month yet: December 1 alone would say what December is like. */
const FEWEST_DAYS = 5;

const sumOf = (parts: readonly AttendancePart[], what: "away" | "of" | "students") =>
  parts.reduce((total, part) => total + part[what], 0);

function mergeAttendance(parts: readonly AttendancePart[]): AttendancePart[] {
  return [...Map.groupBy(parts, ({ key }) => key)].map(([key, own]) => ({
    away: sumOf(own, "away"),
    key,
    of: sumOf(own, "of"),
    students: sumOf(own, "students"),
  }));
}

type By = "class" | "day" | "grade" | "month" | "whole";

async function readDays(
  { facts, query: { classIds, gradeKeys, subjectKeys }, schoolId }: QueryContext,
  { by, period }: { by: By; period: Period },
): Promise<{ notBySubject: boolean; parts: AttendancePart[] }> {
  const answers = await addUp({
    classIds,
    facts,
    read: async (classId) => {
      const asked = { by, classId, classIds, gradeKeys, schoolId, subjectKeys, ...period };
      const answer = await askSchoolNow(countAttendanceBy, asked);
      return answer.status === "ready" ? [answer.data] : null;
    },
  });

  const parts = mergeAttendance(answers.flatMap((answer) => answer.parts));

  return {
    notBySubject: parts.length === 0 && answers.some((answer) => answer.notBySubject),
    parts,
  };
}

/** Who came, or who was away. Whether that changed is told in shares, since no two months have the same days. */
export async function countAttendance(context: QueryContext): Promise<Counted | "when"> {
  const { facts, query } = context;
  const { kind, point } = query;
  const isOfChange = asksOfChange(query);

  const compared = isOfChange
    ? getCompared({ ...facts, ...query })
    : { before: null, by: query.by, period: getPeriod({ ...facts, ...query }) };

  if (!compared.period) {
    return "when";
  }

  const by = compared.by === "subject" ? "whole" : compared.by;

  const [{ notBySubject, parts: now }, before] = await Promise.all([
    readDays(context, { by, period: compared.period }),
    compared.before ? readDays(context, { by, period: compared.before }) : null,
  ]);

  const earlier = new Map(before?.parts.map((part) => [part.key, part]));
  const unit = kind === "away" && !isOfChange ? "count" : "share";

  const toValue = ({ away, of }: AttendancePart) => {
    if (unit === "count") {
      return away;
    }

    return kind === "away" ? away / of : (of - away) / of;
  };

  const parts = inOrder(
    context,
    now.map((part) => {
      const last = earlier.get(part.key);

      return hideFew({
        before: last
          ? hideFew({ ...last, before: null, name: null, value: toValue(last) }).value
          : null,
        key: part.key,
        name: nameKey(context, by, part.key),
        students: part.students,
        value: toValue(part),
      });
    }),
  );

  const full = new Set(
    now.flatMap(({ key, of, students }) =>
      by === "month" && of < students * FEWEST_DAYS ? [] : [key],
    ),
  );

  // Each month next to the others. A day is never compared with another one.
  const isSeries = isOfChange && by === "month";
  const pointKey = isSeries ? null : findPoint({ parts, point });

  return {
    by,
    change: readChange({
      isSeries,
      parts: isSeries ? parts.filter(({ key }) => full.has(key)) : parts,
      point,
      pointKey,
    }),
    comparedWith: compared.before,
    notBySubject,
    parts,
    period: compared.period,
    pointKey,
    unit,
  };
}
