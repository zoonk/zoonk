export function question(
  itemId: string,
  answered: { blank: boolean; isCorrect: boolean } | null = null,
) {
  return {
    answered,
    capsuleKey: null,
    citation: null,
    context: null,
    drill: null,
    entry: null,
    format: "multipleChoice" as const,
    image: null,
    itemId,
    key: null,
    left: null,
    mistakeId: null,
    options: ["Right", "Wrong"],
    question: `Question ${itemId}?`,
    quoted: false,
    right: null,
    select: 1 as const,
    set: null,
    skillId: "skill",
    unit: null,
    visual: null,
  };
}
