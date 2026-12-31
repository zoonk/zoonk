import { getItemPath, getNewPlanPath } from "@/lib/library-paths";
import { getClassPath, getStudentPath } from "@/lib/school-paths";
import { filterClasses, findNamedClasses } from "@zoonk/core/schools/ask/find-classes";
import { findDay } from "@zoonk/core/schools/ask/find-day";
import { type FoundPerson } from "@zoonk/core/schools/ask/find-people";
import { findTasks } from "@zoonk/core/schools/ask/find-tasks";
import { type FoundTopics } from "@zoonk/core/schools/ask/find-topics";
import { type SearchClass } from "@zoonk/core/schools/ask/open-search";
import { type Typed, readTyped } from "@zoonk/core/schools/ask/read-typed";
import { matchWord, toWords } from "@zoonk/core/schools/ask/words";
import { type LucideIcon } from "lucide-react";
import { type PageTask } from "./page-task";
import { type PlanSaid } from "./read-plan-said";
import { type ClassTask, type Filled } from "./use-class-tasks";

const MOST_TASKS = 5;
const MOST_CLASSES = 6;
/** Two students of one name, or the morning's class and the afternoon's. */
const MOST_FILLED = 3;
/** "Math" is enough for "Mathematics". */
const SHORTEST_START = 4;

export type SearchRow =
  | { href: string; id: string; kind: "class"; name: string }
  | { id: string; item: FoundTopics["items"][number]; href: string; kind: "item" }
  | { href: string; id: string; kind: "person"; person: FoundPerson }
  | {
      className: string;
      day: string | undefined;
      href: string;
      id: string;
      kind: "plan";
      title: string;
    }
  /** One of a student's own subjects, or a piece of its work. */
  | { href: string; id: string; kind: "subject"; name: string; subjectKey: string }
  | {
      /** What the sentence filled in: a class, a subject, a person or a day. */
      filled: { className?: string; day?: string; person?: string; subject?: string };
      href: string;
      icon: LucideIcon;
      id: string;
      kind: "task";
      label: string;
    }
  /** It's about a class and nobody said which, so choosing one is what's left. */
  | { icon: LucideIcon; id: string; kind: "pick"; label: string; task: ClassTask };

export type SearchGroup = {
  id: "classes" | "items" | "pages" | "people" | "subjects" | "work";
  rows: SearchRow[];
};

type Known = {
  classes: readonly SearchClass[];
  classTasks: readonly ClassTask[];
  locale: string;
  pageTasks: readonly PageTask[];
  today: string;
};

type Said = { person?: FoundPerson; schoolClass: SearchClass; words: readonly number[] };

function findSubject({ schoolClass, words }: { schoolClass: SearchClass; words: string[] }) {
  const said = schoolClass.subjects.map((subject) => {
    const own = toWords(subject.name);

    const used = words.flatMap((typed, at) =>
      own.some(
        (word) =>
          matchWord({ isDone: true, typed, word }) > 0 ||
          (typed.length >= SHORTEST_START && word.startsWith(typed)),
      )
        ? [at]
        : [],
    );

    return { subject, used };
  });

  const [best] = said.toSorted((a, b) => b.used.length - a.used.length);
  return best && best.used.length > 0 ? best : null;
}

/** The classes a sentence is about: the ones it names, or where the students it names are. */
function listSaid({
  classes,
  people,
  typed,
}: Pick<Known, "classes"> & { people: readonly FoundPerson[]; typed: Typed }): Said[] {
  const named = findNamedClasses({ classes, words: typed.words });

  if (named.classes.length > 0) {
    return named.classes.map((schoolClass) => ({ schoolClass, words: named.used }));
  }

  return people.flatMap((person) => {
    const own = person.classes.flatMap(({ id }) => classes.find((one) => one.id === id) ?? []);
    const [schoolClass] = own;
    const words = typed.words.flatMap((word, at) => (person.named.includes(word) ? [at] : []));
    return schoolClass && words.length > 0 ? [{ person, schoolClass, words }] : [];
  });
}

type Built = { row: SearchRow; said: number };

function fillTask({
  known: { classes, locale, today },
  said,
  task,
  typed,
  used,
}: {
  known: Known;
  said: readonly Said[];
  task: ClassTask;
  typed: Typed;
  used: readonly number[];
}): Built[] {
  const mayIn = classes.filter((one) => task.canIn(one));
  const [only] = mayIn;
  const about = said.filter(({ schoolClass }) => task.canIn(schoolClass));

  // They said where, and it isn't theirs to do there.
  if (said.length > 0 && about.length === 0) {
    return [];
  }

  const isOnly = about.length === 0 && only && mayIn.length === 1;
  const chosen: Said[] = isOnly ? [{ schoolClass: only, words: [] }] : about;

  if (chosen.length === 0) {
    const { icon, id, label } = task;
    return only ? [{ row: { icon, id, kind: "pick", label, task }, said: used.length }] : [];
  }

  return chosen.slice(0, MOST_FILLED).map(({ person, schoolClass, words }: Said) => {
    const fills = (what: keyof Filled) => task.fills?.includes(what) ?? false;

    const day = fills("day")
      ? findDay({ locale, today, without: words, words: typed.words })
      : null;

    const subject = fills("subjectId") ? findSubject({ schoolClass, words: typed.words }) : null;
    const personId = fills("personId") ? person?.id : undefined;

    return {
      row: {
        filled: {
          className: schoolClass.name,
          day: day?.day,
          person: personId && person?.name,
          subject: subject?.subject.name,
        },
        href: task.toPath(schoolClass, { day: day?.day, personId, subjectId: subject?.subject.id }),
        icon: task.icon,
        id: `${task.id}:${schoolClass.id}:${person?.id ?? ""}`,
        kind: "task",
        label: (personId && task.labelForOne) ?? task.label,
      },
      said: new Set([...used, ...words, ...(day?.used ?? []), ...(subject?.used ?? [])]).size,
    };
  });
}

const isClassTask = (task: ClassTask | PageTask): task is ClassTask => "canIn" in task;

function toPageRow({ href, icon, id, label }: PageTask): SearchRow {
  return { filled: {}, href, icon, id, kind: "task", label };
}

function buildTasks({
  known,
  people,
  typed,
}: {
  known: Known;
  people: readonly FoundPerson[];
  typed: Typed;
}): Built[] {
  const { classes, classTasks, pageTasks } = known;
  const said = listSaid({ classes, people, typed });
  const without = [...new Set(said.flatMap(({ words }) => words))];

  // Only the class was said, so what's done there most is a tap away.
  if (without.length === typed.words.length && !said.some(({ person }) => person)) {
    return classTasks
      .flatMap((task) => fillTask({ known, said, task, typed, used: [] }))
      .slice(0, MOST_TASKS);
  }

  return findTasks({ tasks: [...classTasks, ...pageTasks], typed, without })
    .slice(0, MOST_TASKS)
    .flatMap(({ task, used }): Built[] =>
      isClassTask(task)
        ? fillTask({ known, said, task, typed, used })
        : [{ row: toPageRow(task), said: used.length }],
    );
}

const toClassRow = ({ id, name }: Pick<SearchClass, "id" | "name">): SearchRow => ({
  href: getClassPath(id),
  id,
  kind: "class",
  name,
});

/** What's there before anybody types: the places of the menu. */
function listPlaces(pageTasks: readonly PageTask[]): SearchGroup[] {
  const rows = pageTasks.filter(({ isPlace }) => isPlace).map((task) => toPageRow(task));
  return [{ id: "pages", rows }];
}

/** The classes a task may be done in, to choose the one nobody said. */
export function listTaskClasses({
  classes,
  task,
  text,
}: Pick<Known, "classes"> & { task: ClassTask; text: string }): SearchGroup[] {
  const mayIn = classes.filter((one) => task.canIn(one));
  const rows = filterClasses({ classes: mayIn, typed: readTyped(text) });

  return rows.length > 0
    ? [
        {
          id: "classes",
          rows: rows.map((one) => ({
            href: task.toPath(one, {}),
            id: one.id,
            kind: "class",
            name: one.name,
          })),
        },
      ]
    : [];
}

/** What a sentence plans, as a draft its page shows first. Saving it stays the teacher's. */
function listPlanRows({
  items,
  plan: { classIds, day },
}: {
  items: FoundTopics["items"];
  plan: PlanSaid;
}): SearchRow[] {
  return items
    .flatMap(({ classes, id: itemId, title }) =>
      classes
        .filter(({ classId }) => classIds.length === 0 || classIds.includes(classId))
        .map(({ className, gradeKey, subjectId }): SearchRow => ({
          className,
          day,
          href: getNewPlanPath({ day, gradeKey, itemId, subjectId }),
          id: `plan:${itemId}:${subjectId}:${gradeKey}`,
          kind: "plan",
          title,
        })),
    )
    .slice(0, MOST_FILLED);
}

/**
 * Everything these words may mean, in groups, the one that explains most of them first: a name is a
 * person's, "print report cards for 6A" is a page's with 6A in it.
 */
export function buildGroups({
  items,
  people,
  plan,
  text,
  ...known
}: Known & {
  items: FoundTopics["items"];
  people: readonly FoundPerson[];
  /** What `items` were looked up for, when the sentence plans a class. */
  plan: PlanSaid | null;
  text: string;
}): SearchGroup[] {
  const typed = readTyped(text);
  const count = typed.words.length;

  if (count === 0) {
    return listPlaces(known.pageTasks);
  }

  const { classes } = known;
  const tasks = buildTasks({ known, people, typed });
  const alike = filterClasses({ classes, typed }).slice(0, MOST_CLASSES);
  const named = findNamedClasses({ classes, words: typed.words });
  const isByName = people.some((person) => person.named.length === 0);

  const groups: (SearchGroup & { said: number })[] = [
    {
      id: "people",
      rows: people.map((person) => ({
        href: getStudentPath(person.id),
        id: person.id,
        kind: "person",
        person,
      })),
      said: isByName ? count : (people[0]?.named.length ?? 0),
    },
    {
      id: "classes",
      rows: (alike.length > 0 ? alike : named.classes).map((one) => toClassRow(one)),
      said: alike.length > 0 ? count : named.used.length,
    },
    {
      id: "pages",
      rows: tasks.map(({ row }) => row),
      said: Math.max(0, ...tasks.map(({ said }) => said)),
    },
  ];

  const others = groups.toSorted((a, b) => b.said - a.said).map(({ id, rows }) => ({ id, rows }));
  const planRows = plan ? listPlanRows({ items, plan }) : [];

  const itemRows = items.map((item): SearchRow => ({
    href: getItemPath({ itemId: item.id }),
    id: item.id,
    item,
    kind: "item",
  }));

  // Its draft is what the sentence is for. Any other topic goes under what may be pressed already, since the
  // library answers after the rest.
  const found: SearchGroup[] =
    planRows.length > 0
      ? [{ id: "items", rows: planRows }, ...others]
      : [...others, { id: "items", rows: itemRows }];

  return found.filter(({ rows }) => rows.length > 0);
}
