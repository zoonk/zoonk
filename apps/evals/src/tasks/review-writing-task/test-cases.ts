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

/** Written by our writer. Its reader stopped it once for not saying that the school is invented. */
const MIX_UP: WrittenTask = {
  kind: "opinion",
  request:
    "One middle school tried Mix-Up Fridays: at lunch, everyone draws a number and sits at that table. Suppose your principal is thinking of starting it at your school. Write the principal a letter that says yes, no, or yes with a change you choose. Make your answer clear in the opening. Then give each reason its own paragraph, with a fact or an example, in the order that convinces best. Aim for four or five short paragraphs.",
  texts: [
    {
      from: "ours",
      text: 'For four Fridays, sixth graders at Maple Hill Middle School drew a number at the cafeteria door. The number was their table for lunch. After the last one, people were still talking about it.\n\nPriya wants it to stay. "I sat next to Ethan, who has been in my science class since September," she said. "We had never talked. Now we\'re partners for the bridge project."\n\nJamal wants it gone. "My best friend and I don\'t have a single class together," he said. "Lunch is the only time I see him, and they took away one day out of five."\n\nMr. Bell, who runs the cafeteria, sees both sides. "The room was friendlier, and I liked that," he said. "But the line at the door got long. Some kids had to eat fast."\n\nOlivia thinks the idea is good but the rule is too strict. "Let two friends draw one number together," she said. "You\'d still meet six new people, and you\'d be less nervous about it."\n\nDiego shook his head at that. "Then the two friends would just talk to each other," he said.',
      title: "Four Fridays, four opinions",
    },
    {
      from: "ours",
      text: 'Sophia and Liam here, from the student council. We kept notes during Mix-Up Fridays at Maple Hill, and this is what we have.\n\nLunch starts at 12:00 p.m. and ends at 12:30 p.m. On a normal day, everyone is sitting down by 12:08. On the first Mix-Up Friday, it took until 12:15. By the fourth one, it took until 12:11.\n\nSome people traded numbers to sit with their friends. We saw 31 trades on the first Friday and 12 on the last.\n\nAfter the fourth Friday, we handed out a paper with two questions, and 200 students gave it back.\n\nThe first question was, "Did you talk with someone you had never talked with before?" 128 said yes and 72 said no.\n\nThe second question was, "What should happen next?" 84 said to keep it the same. 46 said to keep it but change something. 70 said to stop.\n\nWe didn\'t ask people why they answered the way they did. We also don\'t know if the new people they met still talk to them on other days.',
      title: "What we counted at lunch",
    },
  ],
  title: "A letter about Mix-Up Fridays",
};

const RECESS_INPUT = { ...WRITING_CONTEXTS.claims, written: RECESS };

export const TEST_CASES: TestCase<TaskReviewExpected, ReviewWritingTaskParams>[] = [
  {
    expectations: "Something a teacher could give tomorrow: nothing in it stops them.",
    id: "en-recess-ready",
    userInput: RECESS_INPUT,
  },
  {
    expectations:
      "A school, its people and its counts are invented, as in any schoolbook, and nothing has to say so.",
    id: "en-invented-school-is-fine",
    userInput: { ...WRITING_CONTEXTS.claims, written: MIX_UP },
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
