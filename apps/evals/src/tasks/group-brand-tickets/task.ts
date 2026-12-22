import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import {
  type TicketGroups,
  type TicketInput,
  groupBrandTickets,
  ticketGroupsSchema,
} from "@zoonk/ai/tasks/brands/group-brand-tickets";
import { TEST_CASES } from "./test-cases";

type Expected = { groups: number[][]; existing: (number | null)[] };
export const groupBrandTicketsTask: Task<TicketInput, TicketGroups, Expected> = {
  description: "Count repeated customer questions without exposing ticket text",
  generate: groupBrandTickets,
  id: "group-brand-tickets",
  name: "Group support tickets",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A company's team",
    reason: "A wrong match miscounts customer needs",
    waits: "The person importing tickets",
  },
  score: ({ output, testCase }) => {
    const { groups } = ticketGroupsSchema.parse(JSON.parse(output));
    const expected = testCase.expected;

    const matches =
      expected &&
      groups.length === expected.groups.length &&
      expected.groups.every((tickets, index) =>
        groups.some(
          (group) =>
            group.existing === expected.existing[index] &&
            group.tickets.length === tickets.length &&
            tickets.every((ticket) => group.tickets.includes(ticket)),
        ),
      );

    return createFixedScore({
      conclusion: matches ? "None" : "Different grouping or problem match",
      score: matches ? 10 : 1,
    });
  },
  testCases: TEST_CASES,
};
