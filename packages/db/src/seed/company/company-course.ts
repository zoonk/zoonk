import { en } from "../_utils/localize";
import { outlineLesson, skill, withPractice } from "../library/content";
import { companyCovers } from "../library/covers/company-covers";
import { type SeedCourse } from "../library/types";

export const PAID_ON_TIME = {
  summary: "Customers pay late, so there isn’t always money when bills are due.",
  title: "Get paid on time",
};

const dueDate = withPractice(
  outlineLesson(
    "due-date",
    { description: en("Name the day an invoice has to be paid."), title: en("Put a day on it") },
    ["due-date"],
  ),
  {
    answer: en("“Due May 15”"),
    correction: en(
      "Each customer reads “soon” their own way, so it waits behind bills with a day.",
    ),
    distractor: en("“Please pay soon”"),
    example: en(
      "You repair a bike on May 1 and send the bill. **“Pay within 14 days”** makes your customer count. **“Due May 15”** tells them the day.",
    ),
    question: en("Which line gets your invoice onto your customer’s calendar?"),
    reason: en("A day can go straight onto a calendar, with nothing to work out."),
    takeaway: en("Write the day itself, never “soon” or a number of days to count."),
  },
);

const sameDay = withPractice(
  outlineLesson(
    "same-day",
    {
      description: en("Send the invoice while the work is fresh."),
      title: en("Send it the same day"),
    },
    ["same-day-invoice"],
  ),
  {
    answer: en("Today, before you pack up"),
    correction: en("The 14 days only start once it’s sent, so waiting pushes your money back too."),
    distractor: en("At the end of the month"),
    example: en(
      "You finish a garden on May 3. Send the invoice that day with 14 days to pay, and the money is due May 17. Send it on May 31, and it’s due **June 14**.",
    ),
    question: en("You just finished painting a kitchen. When do you send the invoice?"),
    reason: en("The time to pay starts today, and your customer still remembers the job."),
    takeaway: en("The time to pay starts when you send it, so send it the day you finish."),
  },
);

const reminder = withPractice(
  outlineLesson(
    "reminder",
    {
      description: en("Remind a customer before the day arrives."),
      title: en("Remind them early"),
    },
    ["early-reminder"],
  ),
  {
    answer: en("May 12: “A quick note that this is due on Friday.”"),
    correction: en("By then it’s already late, and the message has to be about a problem."),
    distractor: en("May 22: “Your payment is a week late.”"),
    example: en(
      "Most late payers just forgot. A short note **three days before** gives them time to pay and gives you nothing awkward to say.",
    ),
    question: en("An invoice is due Friday, May 15. Which message do you send?"),
    reason: en("It’s friendly, it’s early, and paying on time is still easy."),
    takeaway: en("One short note a few days before beats several after."),
  },
);

/** The answer to the seeded company's problem, short enough to walk whole. */
export const paidOnTimeCourse: SeedCourse = {
  category: "business",
  chapters: [
    {
      description: en("Send invoices people pay by the day they’re due."),
      key: "paid-on-time",
      lessons: [dueDate, sameDay, reminder],
      level: "beginner",
      objectives: [dueDate.description, sameDay.description, reminder.description],
      title: en("Get paid on time"),
    },
  ],
  covers: companyCovers,
  description: en("Send invoices people pay by the day they’re due."),
  format: "core",
  items: [],
  key: "marlowick-paid-on-time",
  languages: ["en"],
  skills: [
    skill("due-date", "beginner", {
      description: dueDate.description,
      name: en("Write an invoice’s due date"),
    }),
    skill("same-day-invoice", "beginner", {
      description: sameDay.description,
      name: en("Time an invoice"),
    }),
    skill("early-reminder", "beginner", {
      description: reminder.description,
      name: en("Write a payment reminder"),
    }),
  ],
  slug: en("get-paid-on-time"),
  title: en("Get paid on time"),
};
