import { societyReasoningActivities } from "./society-reasoning";

const { categorize } = societyReasoningActivities;

/** The last question of a lesson on one drawing: each thing goes to the place it ends on. */
export function drawnSort(drawing: string) {
  return {
    ...categorize,
    fields: {
      ...categorize.fields,
      drawn: {
        asks: categorize.fields.items.map(({ id }) => ({
          ask: "Where does it go?",
          icon: "ball",
          itemId: id,
        })),
        drawing,
        endings: categorize.fields.groups.map(({ id }, place) => ({
          groupId: id,
          part: { height: 60, width: 80, x: 0, y: 0 },
          place,
        })),
        kind: "endings" as const,
      },
    },
  };
}
