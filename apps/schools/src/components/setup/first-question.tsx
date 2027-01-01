import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { ClassDoubt, NoClassDoubt, TeachesDoubt } from "./class-doubts";
import { EmailDoubt, GradeDoubt, LanguageDoubt, PairDoubt, SharedNameDoubt } from "./grade-doubts";
import { type Asking } from "./list-question";

/** The first thing a list doesn't say, as a page. Null once it says everything. */
export function getFirstQuestion({
  asking,
  doubts,
}: {
  asking: Asking;
  doubts: SeenImport["doubts"];
}): React.ReactNode {
  if (doubts.noClass > 0) {
    return <NoClassDoubt asking={asking} />;
  }

  if (doubts.pair) {
    return <PairDoubt asking={asking} doubt={doubts.pair} />;
  }

  if (doubts.sharedName) {
    return <SharedNameDoubt asking={asking} name={doubts.sharedName.name} />;
  }

  if (doubts.emails) {
    return <EmailDoubt asking={asking} email={doubts.emails} />;
  }

  if (doubts.language) {
    return <LanguageDoubt asking={asking} />;
  }

  const [one] = doubts.classes;
  const [grade] = doubts.grades;

  if (one) {
    return <ClassDoubt asking={asking} doubt={one} key={one.key} />;
  }

  if (grade) {
    return <GradeDoubt asking={asking} doubt={grade} key={grade.key} />;
  }

  return doubts.teaches.length > 0 ? (
    <TeachesDoubt asking={asking} subjects={doubts.teaches} />
  ) : null;
}
