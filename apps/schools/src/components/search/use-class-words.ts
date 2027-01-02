import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { useExtracted } from "next-intl";

/** The words people use for each thing done in a class, with what the school's place calls its grades. */
export function useClassWords(words: Words | null) {
  const t = useExtracted();

  return {
    ask: t({
      description:
        "[search-words] What people at a school type to find the page where a teacher asks the whole class a question at once and everybody answers with a paper card or a screen. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "ask class, quick question, poll, answer cards, raise cards, live quiz",
    }),
    attendance: t({
      description:
        "[search-words] What people at a school type to find the page where a class's attendance is taken or corrected. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "take attendance, roll call, register, absent, absence, missing, late, tardy, present, came, correct attendance",
    }),
    away: t({
      description:
        "[search-words] What a school's office types when a family calls to say their child won't come to school or comes later. Not shown: list the words people really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "won’t be at school, not coming, will be absent, away, sick, ill, sick today, stays home, called in sick, coming later, running late, doctor’s appointment",
    }),
    comments: t({
      description:
        "[search-words] What people at a school type to find the page where a teacher writes the comments of report cards. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "write comments, report card comments, remarks, feedback for families",
    }),
    diary: `${words?.diary}, ${t({
      description:
        "[search-words] What people at a school type to find the page that prints what a teacher hands in for each term: every day's attendance, what was taught and the grades. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "print class diary, class record, record book, print attendance, attendance sheet, print lessons taught, print grades, hand in",
    })}`,
    give: t({
      description:
        "[search-words] What people at a school type to find the page where a teacher gives a class something to do. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "give homework, assign, assignment, make test, new test, exam, mock exam, practice test, quiz, practice, exercises, essay, writing, read aloud",
    }),
    grades: `${words?.marks}, ${words?.mark}, ${words?.council}, ${t({
      description:
        "[search-words] What people at a school type to find the page with a class's grades. Not shown: list the words teachers really use in this language, with commas between them, the ones this app itself never uses too, such as “marks” for grades, and leave out small words such as “the”.",
      message:
        "grades, marks, enter grades, enter marks, change grade, wrong grade, average, close term, gradebook, points, recovery",
    })}`,
    keys: t({
      description:
        "[search-words] What people at a school type to find how a class's students get in: a paper card with a code, pictures only the child knows, or a code on the board. Not shown: list the words teachers really use in this language, with commas between them, the ones this app itself never uses too, such as “sign in” for logging in, and leave out small words such as “the”.",
      message:
        "lost card, new card, print cards, login card, forgot password, forgot pictures, class code, log in, sign in, get in, locked out, student access",
    }),
    message: t({
      description:
        "[search-words] What people at a school type to find the page that writes a message to families. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "message, write families, tell parents, send message, notify, announcement, notice, mother, father, mom, dad, family, call home, permission",
    }),
    note: t({
      description:
        "[search-words] What people at a school type to find where a teacher writes something down about a student. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "note, write down, behavior, behaviour, incident, fight, praise, occurrence",
    }),
    papers: `${words?.reportCard}, ${t({
      description:
        "[search-words] What people at a school type to find the page that prints a class's report cards. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "print report cards, report card, print marks, term report, transcript, final grades, print grades",
    })}`,
    plan: t({
      description:
        "[search-words] What people at a school type to find what a class will be taught and what it was taught already. Not shown: list the words teachers really use in this language, with commas between them, the ones this app itself never uses too, such as “class plan” for a lesson plan, and leave out small words such as “the”.",
      message:
        "lesson plan, class plan, plan class, next class, already taught, covered topics, syllabus",
    }),
    report: t({
      description:
        "[search-words] What people at a school type to find one page about what a class did in a term and what it knows. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "class report, who did the work, participation, what they know, skills, progress, class results, download results",
    }),
    setup: t({
      description:
        "[search-words] What people at a school type to find the page that sets up one class: its subjects, its teachers and when it meets. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "class teacher, change teacher, add subject, remove subject, timetable, schedule, hours, rename class, delete class",
    }),
    small: t({
      description:
        "[search-words] The small words around what a teacher wants to teach, as in “plan a lesson about fractions for 7B on Tuesday”. Not shown: list this language's own words for “a”, “the”, “about”, “for”, “with”, “in” and “on” in all their forms, with commas between them.",
      message: "a, an, the, about, for, with, in, on, of, to, my, class, lesson, please",
    }),
    work: t({
      description:
        "[search-words] What people at a school type to find the work a class was given and what students handed in. Not shown: list the words teachers really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "homework, handed in, turned in, correct work, check work, test results, scan tests, due",
    }),
  };
}
