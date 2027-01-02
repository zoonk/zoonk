import { useExtracted } from "next-intl";

/** The words people use for a page whose own name may say it another way, by its address. */
export function usePageWords(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    "/ask": t({
      description:
        "[search-words] What people at a school type to find the page where they ask about its numbers. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "ask question, how many, numbers, compare, trend",
    }),
    "/classes": t({
      description:
        "[search-words] What people at a school type to find the list of its classes. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "classes, groups, homeroom, sections",
    }),
    "/help": t({
      description:
        "[search-words] What people at a school type to write to the people who make the app. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "help, support, contact, problem, not working, bug, suggestion",
    }),
    "/library": t({
      description:
        "[search-words] What teachers type to find the library of official topics, each with a lesson, an activity, a worksheet and a quick check. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "library, lessons, activities, worksheets, curriculum, standards, topics, skills, materials, print worksheet, upload file, my own material, slides, document, handout",
    }),
    "/messages": t({
      description:
        "[search-words] What people at a school type to find what they and families wrote each other. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "messages, inbox, conversations, replies, families wrote, answer parent",
    }),
    "/people": t({
      description:
        "[search-words] What people in a school's office type to find the page with everybody's records, where they add a student, move one to another class or change a phone. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "people, students, staff, teachers, new student, add student, enroll, enrollment, transfer student, move class, left school, phone number, address, birthday, custody, guardian, official number",
    }),
    "/results": t({
      description:
        "[search-words] What principals type to find how the whole school is doing. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "results, performance, school average, statistics, charts, reports, compare grades, marks, participation, usage, who uses it",
    }),
    "/settings": t({
      description:
        "[search-words] What people at a school type to find its settings. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "settings, options, configure, preferences",
    }),
    "/settings/ai": t({
      description:
        "[search-words] What people at a school type to find what artificial intelligence may do there. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "artificial intelligence, chatbot, turn off intelligence, robot, automatic",
    }),
    "/settings/data": t({
      description:
        "[search-words] What people at a school type to find where students' records are, take them out or delete them. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "download data, export data, backup, delete student, forget student, privacy, records, leave Zoonk",
    }),
    "/settings/grading": t({
      description:
        "[search-words] What principals type to find which official curriculum the school follows and how it grades. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message:
        "curriculum, standards, passing grade, grade scale, marks, mark scale, letters, weights, how we grade, minimum attendance",
    }),
    "/settings/history": t({
      description:
        "[search-words] What principals type to find who saw or changed something in the school's records. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "history, log, audit, who changed, who saw, changed grade, changed mark, deleted",
    }),
    "/settings/messages": t({
      description:
        "[search-words] What principals type to find when families get messages from the school. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "quiet hours, message times, families messages settings, night messages",
    }),
    "/settings/notes": t({
      description:
        "[search-words] What principals type to find the ready-made notes teachers write with one tap. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "quick notes, note choices, behavior list",
    }),
    "/settings/roles": t({
      description:
        "[search-words] What principals type to find what each job at the school may see and change. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "permissions, access, roles, who can see, coordinator access, allow teachers",
    }),
    "/settings/school": t({
      description:
        "[search-words] What principals type to find the school's own name, logo and color. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "school name, logo, crest, color, school details",
    }),
    "/settings/students": t({
      description:
        "[search-words] What principals type to choose how each grade's students log in: with a card, pictures or a password. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "choose cards, choose pictures, login settings, sign in settings, password settings",
    }),
    "/settings/talk": t({
      description:
        "[search-words] What principals type to choose the people a student can ask to talk to. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "counselor, trusted adult, help students, student support",
    }),
    "/settings/tools": t({
      description:
        "[search-words] What principals type to turn parts of the app on and off. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "turn off, turn on, features, tools, hide",
    }),
    "/settings/year": t({
      description:
        "[search-words] What people in a school's office type to find the school year's dates and terms. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "school year, term dates, next year, close year, new year, back to school",
    }),
    "/settings/year/days": t({
      description:
        "[search-words] What school staff type to find holidays and days without class. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "calendar, holiday, no school, school closures, make up days, add a day",
    }),
    "/today": t({
      description:
        "[search-words] What people at a school type to find the page with their day. Not shown: list the words they really use in this language, with commas between them, and leave out small words such as “the”.",
      message: "today, home, start, day",
    }),
  };
}
