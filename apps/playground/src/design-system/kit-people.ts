/** What there is to learn as pictures, and people as faces: for the products a company or a school runs. */
export const PEOPLE_KIT_PIECES = [
  {
    file: "packages/learn/src/_components/picture-card.tsx",
    id: "picture-card",
    states: [
      { id: "states", label: "Every state" },
      { id: "shelf", label: "Rows on a phone" },
      { id: "cover", label: "Under a cover" },
      { id: "seven", label: "Seven" },
      { id: "few", label: "Two and three" },
      { id: "german", label: "Long words" },
    ],
    summary:
      "A picture over its name: a line drawing until it's ready, a spinner while it's made, a check and a quiet name once it's done, a mark in its corner, one small thing under its name, and a dashed one to add another. In a cover's shelf the cards are rows on a phone.",
    title: "Picture card",
  },
  {
    file: "packages/learn/src/_components/picture-row.tsx",
    id: "picture-row",
    states: [
      { id: "states", label: "Every state" },
      { id: "german", label: "Long words" },
    ],
    summary:
      "A list's row that starts with a sticker or a face: its name, one small thing and a chevron.",
    title: "Picture row",
  },
  {
    file: "packages/learn/src/_components/course-cover.tsx",
    id: "course-cover",
    states: [
      { id: "shelf", label: "A shelf" },
      { id: "sixty", label: "Sixty" },
      { id: "three", label: "Three" },
      { id: "german", label: "Long words" },
    ],
    summary:
      "A course by its picture on its ground, with its name and one thing under it. A draft is a line drawing with a chip. The shelf takes two across on a phone and up to seven on a wide screen.",
    title: "Course cover",
  },
  {
    file: "packages/learn/src/_components/person-face.tsx",
    id: "person-face",
    states: [
      { id: "sizes", label: "Every size" },
      { id: "states", label: "Every state" },
      { id: "grounds", label: "The eight grounds" },
      { id: "stacks", label: "Overlapped" },
      { id: "three", label: "A wall of three" },
      { id: "wall", label: "A wall of sixty" },
      { id: "picking", label: "Picking" },
    ],
    summary:
      "A person by their photo, or their initials on a soft ground that's always theirs. A check is done and a blue ring is under way; what isn't started says nothing. Overlapped they're a team, and on a wall each has their name.",
    title: "Person",
  },
  {
    file: "packages/learn/src/_components/people-meter.tsx",
    id: "people-meter",
    states: [{ id: "sizes", label: "Every size" }],
    summary: "How many of them have done it: a square a person up to eight, a thin bar after that.",
    title: "People meter",
  },
  {
    file: "packages/learn/src/_components/ground.ts",
    id: "ground",
    states: [{ id: "all", label: "Every ground" }],
    summary:
      "What stands behind a picture or a face. A company's own color is a wash of it, and neutral when it has no hue or one that reads as our amber or red.",
    title: "Ground",
  },
  {
    file: "packages/learn/src/stickers/stickers.ts",
    id: "stickers",
    states: [{ id: "all", label: "All of them" }],
    summary:
      "The library's pictures that a screen names itself, such as a kind of work or an empty list's. They ship with the code.",
    title: "Fixed stickers",
  },
] as const;
