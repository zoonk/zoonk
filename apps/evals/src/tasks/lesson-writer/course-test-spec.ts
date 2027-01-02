import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { planCourseTest } from "@zoonk/core/library/lessons/course-test/course-test-spec";

const PAGES = `<page ref="S1-p1" of="Workshop playbook, page 1">
# Loans
A customer whose bike stays overnight can borrow one of ours. Take a photo of the loaner and of an ID before every loan. The customer signs the yellow card. Loaners come back before 18:00. After that it's 12 euros, once. Children's bikes are never lent.
The spare battery key hangs behind the compressor. An e-bike leaves with at least 80% of charge.
A scratch that isn't in the photo is 25 euros. A flat tire is on us.
</page>`;

const COURSE_LESSONS = `1. Check who can borrow
A customer whose bike stays overnight can borrow one of ours. A bike fixed while they wait doesn't count.
Marta leaves her city bike until tomorrow. Can she borrow one? Yes: it stays overnight.
Children's bikes are never lent. Paul's son leaves his small bike for the week. We can't lend him one of that size.

2. Hand the bike over
Before every loan, take two photos: the loaner and an ID. Then the customer signs the yellow card.
An e-bike leaves with at least 80% of charge. The spare battery key hangs behind the compressor.
Ana is in a hurry and says you know her. Take the photo of her ID anyway: it's before every loan.

3. Take it back
Loaners come back before 18:00. After that it's 12 euros, once, however late it is.
A scratch that isn't in the photo is 25 euros. A flat tire is on us.
Tom brings his at 18:40 with a flat tire. He pays 12 euros, and nothing for the tire.`;

/** The questions at the end of a company's course, in the words the company uses. */
export const COURSE_TEST: Omit<WriteLessonDraftParams, "activityTemplates"> = {
  chapterTitle: "Lend a bike",
  country: null,
  courseLessons: COURSE_LESSONS,
  courseTitle: "Lend a customer a bike",
  houseWords: { avoids: ["customer", "loaner"], uses: ["rider"] },
  language: "en",
  level: "beginner",
  material: PAGES,
  spec: planCourseTest({
    about: "The whole course, with questions only",
    lessons: [
      {
        canDo: "Tell who can borrow a bike and who can't",
        description: "Only a customer whose bike stays overnight, and never a children's bike.",
        rules: [
          "A customer whose bike stays overnight can borrow one of ours.",
          "Children's bikes are never lent.",
        ],
        skill: "Tell who can borrow a bike",
        title: "Check who can borrow",
      },
      {
        canDo: "Hand a loaner over with everything it needs",
        description: "Two photos, the yellow card and 80% of charge.",
        rules: [
          "Take a photo of the loaner and of an ID before every loan.",
          "The customer signs the yellow card.",
          "An e-bike leaves with at least 80% of charge.",
        ],
        skill: "Hand a bike over",
        title: "Hand the bike over",
      },
      {
        canDo: "Take a loaner back and charge what's due",
        description: "Before 18:00, then 12 euros once. 25 euros for a new scratch.",
        rules: [
          "Loaners come back before 18:00. After that it's 12 euros, once.",
          "A scratch that isn't in the photo is 25 euros. A flat tire is on us.",
        ],
        skill: "Take a bike back",
        title: "Take it back",
      },
    ],
    title: "The last questions",
  }),
  team: "Halden Bikes",
};
