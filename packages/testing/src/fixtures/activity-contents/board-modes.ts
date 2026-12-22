export const boardModes = {
  place: {
    check: { explanation: "Track printing from the first copy to the last.", kind: "interaction" },
    fields: {
      cards: [
        {
          accepts: ["active"],
          label: "Posters",
          reason: "The last copy is still to come.",
          state: "Half printed.",
        },
        {
          accepts: ["done"],
          label: "Badges",
          reason: "Every copy reached the customer.",
          state: "All delivered.",
        },
        {
          accepts: ["waiting"],
          label: "Invitations",
          reason: "No copies yet.",
          state: "The design is approved. Printing starts tomorrow.",
        },
      ],
      columns: { active: "Doing", done: "Done", waiting: "To do" },
      mode: "place",
    },
    practice: {
      bridge: { text: "Show the next shift where printing stands.", title: "Your print shop" },
      hints: [{ text: "Pick a card, then a column." }, { text: "Has the first copy started?" }],
    },
    prompt: "Place each order.",
    template: "board",
  },
};
