import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { ClassDoubts, NoClassDoubt, TeachesDoubt } from "./class-doubts";
import { EmailDoubt, GradeDoubt, LanguageDoubt, PairDoubt, SharedNameDoubt } from "./grade-doubts";
import { type Asking } from "./list-question";
import { BirthDatesDoubt, NameDoubt } from "./row-doubts";
import { SamePersonDoubt } from "./same-person-doubts";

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

  const [grade] = doubts.grades;
  const [pair] = doubts.samePerson;
  const births = doubts.rows.filter(({ problem }) => problem === "birthDate");
  const [named, ...others] = doubts.rows.filter(({ problem }) => problem !== "birthDate");

  if (doubts.classes.length > 0) {
    return <ClassDoubts asking={asking} classes={doubts.classes} />;
  }

  if (named) {
    return <NameDoubt asking={asking} doubt={named} key={named.id} left={others.length} />;
  }

  if (births.length > 0) {
    return <BirthDatesDoubt asking={asking} doubts={births} />;
  }

  if (pair) {
    return <SamePersonDoubt asking={asking} doubt={pair} />;
  }

  if (grade) {
    return <GradeDoubt asking={asking} doubt={grade} key={grade.key} />;
  }

  return doubts.teaches.length > 0 ? (
    <TeachesDoubt asking={asking} subjects={doubts.teaches} />
  ) : null;
}
