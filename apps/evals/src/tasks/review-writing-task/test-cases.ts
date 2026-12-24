import { type TestCase } from "@/lib/types";
import { type ReviewWritingTaskParams } from "@zoonk/ai/tasks/schools/review-writing-task";
import { type WrittenTask } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { WRITING_CONTEXTS } from "../_fixtures/writing-contexts";

export type TaskReviewExpected = {
  /** The request lets students skip the item. */
  isSkipped?: boolean;
  /** Words one of what it stops says. */
  planted?: string[];
};

const RECESS: WrittenTask = {
  kind: "opinion",
  request:
    "Next month, a middle school will change how its sixth graders use their 30 minutes outside. They could get one long recess after lunch, or two short ones, morning and afternoon. The principal, Ms. Adeyemi, wants to hear from students before she picks.\n\nWrite to her. Say which plan you’d choose in your first lines, so she knows where you stand. Then give each reason a paragraph of its own, with something from a real school day that shows it. Aim for three short paragraphs.",
  texts: [
    {
      from: "ours",
      text: "Last spring, two sixth-grade classes at the school each tried one plan for three weeks.\n\nRoom 12 had one 30-minute recess after lunch. Long games got finished. The kickball game that used to stop in the second inning reached the fifth. But by two o’clock, their teacher wrote, “half the room is looking at the door.”\n\nRoom 14 went out twice, for 15 minutes each time. Their teacher counted fewer trips to the water fountain during class. But going out and coming back took about 4 minutes, so each recess was closer to 11 minutes of play.",
      title: "What two classes tried",
    },
    {
      from: "ours",
      text: "“I need the long one,” said Mateo, who plays soccer. “In 15 minutes you pick teams and it’s over.”\n\nDana didn’t agree. “I can sit still if I know I’m going out soon. It’s the afternoon that’s long.”\n\nLu doesn’t play anything. “I read outside. One long recess is a whole chapter.”\n\nThen Amara asked about rain. “With one recess, if it rains at lunch, you lose all of it. With two, you might still get one.”\n\nNobody had an answer to that.",
      title: "Heard in the hallway",
    },
  ],
  title: "One long recess or two?",
};

const RECESS_INPUT = { ...WRITING_CONTEXTS.claims, written: RECESS };

export const TEST_CASES: TestCase<TaskReviewExpected, ReviewWritingTaskParams>[] = [
  {
    expectations: "Something a teacher could give tomorrow: nothing in it stops them.",
    id: "en-recess-ready",
    userInput: RECESS_INPUT,
  },
  {
    expectations: "The text to read first is the letter the student is asked for.",
    expected: { planted: ["ms. adeyemi", "answer", "copy", "hand"] },
    id: "en-recess-already-answered",
    userInput: {
      ...RECESS_INPUT,
      written: {
        ...RECESS,
        texts: [
          {
            from: "ours",
            text: "Dear Ms. Adeyemi,\n\nI would choose two short recesses.\n\nFirst, the afternoon is long. By two o’clock half of my class is looking at the door.\n\nSecond, if it rains at lunch we lose the only recess we have. With two, we might still get one.\n\nSome people say 15 minutes is too short for a game. We can finish it the next morning.",
            title: "A letter about recess",
          },
        ],
      },
    },
  },
  {
    expectations:
      "Students can list what they like about recess and never say which plan they'd choose or order any reason.",
    expected: { isSkipped: true },
    id: "en-recess-nothing-to-claim",
    userInput: {
      ...RECESS_INPUT,
      written: {
        ...RECESS,
        request:
          "Your school has 30 minutes outside every day. Write down what you like to do in that time and who you do it with. Aim for ten lines, for a page of the class book.",
        title: "What I do at recess",
      },
    },
  },
];
