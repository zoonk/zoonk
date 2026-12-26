import { getSubjectPath } from "@/lib/school-paths";
import { findTasks } from "@zoonk/core/schools/ask/find-tasks";
import { type OwnSearch } from "@zoonk/core/schools/ask/open-own-search";
import { readTyped } from "@zoonk/core/schools/ask/read-typed";
import { getItemHref } from "../student-app/use-open-item";
import { type SearchGroup } from "./build-groups";
import { type PageTask } from "./use-page-tasks";

const MOST_WORK = 8;

/** A student's own: their subjects, their work by its title, and the few pages they have. */
export function buildOwnGroups({
  own,
  pageTasks,
  text,
}: {
  own: OwnSearch | null;
  pageTasks: readonly PageTask[];
  text: string;
}): SearchGroup[] {
  const typed = readTyped(text);
  const isTyped = typed.words.length > 0;

  const pages = isTyped
    ? findTasks({ tasks: pageTasks, typed }).map(({ task }) => task)
    : pageTasks.filter(({ isPlace }) => isPlace);

  const subjects = (own?.subjects ?? []).map((subject) => ({
    label: subject.name,
    subject,
    words: "",
  }));

  const work = (own?.work ?? []).map((item) => ({ item, label: item.title, words: item.title }));

  const groups: SearchGroup[] = [
    {
      id: "subjects",
      rows: (isTyped
        ? findTasks({ tasks: subjects, typed }).map(({ task }) => task)
        : subjects
      ).map(({ subject: { id, key, name } }) => ({
        href: getSubjectPath(id),
        id,
        kind: "subject",
        name,
        subjectKey: key,
      })),
    },
    {
      id: "work",
      rows: (isTyped ? findTasks({ tasks: work, typed }) : [])
        .slice(0, MOST_WORK)
        .flatMap(({ task: { item } }) => {
          const href = getItemHref(item);

          return href
            ? [
                {
                  href,
                  id: item.key,
                  kind: "subject" as const,
                  name: item.title,
                  subjectKey: item.subject.key,
                },
              ]
            : [];
        }),
    },
    {
      id: "pages",
      rows: pages.map(({ href, icon, id, label }) => ({
        filled: {},
        href,
        icon,
        id,
        kind: "task",
        label,
      })),
    },
  ];

  return groups.filter(({ rows }) => rows.length > 0);
}
