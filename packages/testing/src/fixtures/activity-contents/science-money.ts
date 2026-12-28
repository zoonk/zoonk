import { explained } from "./activity-checks";

export const scienceMoneyActivities = {
  processOrder: {
    check: explained(
      "Light comes first. It splits water and charges ATP and NADPH, which power the Calvin cycle that builds the sugar a plant stores.",
    ),
    fields: {
      steps: [
        { icon: "sun", id: "absorb", text: "Chlorophyll absorbs sunlight" },
        {
          icon: "droplets",
          id: "split",
          text: "Water is split, releasing oxygen",
          why: "The absorbed light energy is what splits water.",
        },
        {
          icon: "battery-charging",
          id: "store",
          text: "Light energy is stored in ATP and NADPH",
          why: "Splitting water frees the electrons that charge ATP and NADPH.",
        },
        {
          icon: "refresh-cw",
          id: "calvin",
          text: "The Calvin cycle builds sugar from CO₂",
          why: "The Calvin cycle runs on the ATP and NADPH that light made.",
        },
        {
          icon: "wheat",
          id: "starch",
          text: "The plant stores sugar as starch",
          why: "There has to be sugar before any can be stored.",
        },
      ],
    },
    prompt: "How does a leaf turn light into sugar?",
    template: "processOrder",
  },
};
