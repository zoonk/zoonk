import { useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type SchoolMenu } from "../app/school-navigation";
import { type PlanSaid, readPlanSaid } from "./read-plan-said";
import { type SearchSchool } from "./school-search";
import { useClassTasks } from "./use-class-tasks";
import { useClassWords } from "./use-class-words";
import { type Known } from "./use-search-start";
import { useTopics } from "./use-topics";

export type LibrarySaid = ReturnType<typeof useTopics> & {
  /** What the sentence plans. `items` were looked up for its topic then. */
  plan: PlanSaid | null;
};

/** The official topics of what's typed, or of what a sentence wants to plan. */
export function useLibrarySaid({
  menu,
  school,
  staff,
  typed,
}: {
  menu: SchoolMenu;
  school: SearchSchool;
  staff: Known["staff"];
  typed: string;
}): LibrarySaid {
  const locale = useAppLocale();
  const today = useTodayInZone(school.timeZone);
  const words = staff?.words ?? null;
  const classTasks = useClassTasks({ canWriteFamilies: school.keepsRecords, words });
  const { small } = useClassWords(words);
  const enabled = menu.areas?.teaching === "change";

  const plan = enabled
    ? readPlanSaid({
        classTasks,
        classes: staff?.classes ?? [],
        locale,
        smallWords: small,
        text: typed,
        today,
      })
    : null;

  return { ...useTopics({ enabled, schoolId: school.id, typed: plan?.topic ?? typed }), plan };
}
