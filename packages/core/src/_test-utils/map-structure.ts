export const MAP_STRUCTURE = {
  branches: ["Atom", "Nucleus", "Electron"].map((title) => ({
    drawing: title,
    explanation: `What ${title} means`,
    points: [title],
    title,
  })),
  centralIdea: "Matter is made of atoms",
  comparison: null,
  summary: "Atoms have a nucleus and electrons",
  title: "Atoms",
};
