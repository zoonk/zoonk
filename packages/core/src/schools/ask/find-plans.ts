import "server-only";
import { getPlanList } from "../teaching/get-plan-list";
import { type PlansAnswer, type QueryContext } from "./query-answer";
import { type QuestionClass, type QuestionFacts } from "./question-facts";

const MOST_CLASSES = 3;
const MOST_ROWS = 6;

/** Classes whose plans they may see. */
export const listPlanned = ({ classes }: Pick<QuestionFacts, "classes">): QuestionClass[] =>
  classes.filter(({ areas }) => areas.teaching);

/** What the classes it's about do next and when they're free, or that it has to say which class. */
export async function findPlans({ facts, query }: QueryContext): Promise<PlansAnswer | "where"> {
  const { classIds, gradeKeys, subjectKeys } = query;

  const about = listPlanned(facts).filter(
    ({ gradeKeys: own, id }) =>
      (classIds.length === 0 || classIds.includes(id)) &&
      (gradeKeys.length === 0 || own.some((key) => gradeKeys.includes(key))),
  );

  if (about.length > (classIds.length > 0 ? MOST_CLASSES : 1)) {
    return "where";
  }

  const answers = await Promise.all(about.map(({ id }) => getPlanList({ classId: id })));
  const lists = answers.flatMap((answer) => (answer.status === "ready" ? [answer.data] : []));

  const isAsked = ({ track }: { track: { subjectKey: string } }) =>
    subjectKeys.length === 0 || subjectKeys.includes(track.subjectKey);

  return {
    classNames: about.map(({ name }) => name),
    coming: lists
      .flatMap(({ coming }) => coming.filter((one) => isAsked(one)))
      .toSorted((a, b) => a.plan.day.localeCompare(b.plan.day))
      .slice(0, MOST_ROWS),
    free: lists
      .flatMap(({ free }) => free.filter((one) => isAsked(one)))
      .toSorted((a, b) => a.time.day.localeCompare(b.time.day)),
    is: "plans",
    query,
    suggested: lists
      .flatMap(({ suggested }) => suggested.filter((one) => isAsked(one)))
      .toSorted((a, b) => a.time.day.localeCompare(b.time.day))
      .slice(0, MOST_ROWS),
    today: facts.today,
  };
}
