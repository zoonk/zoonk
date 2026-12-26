import { loadCurriculum } from "../curricula/load-curriculum";

/** Items for grade 6 math under a publisher of their own, all about writing or none. */
export async function loadTestCurriculum({
  curriculum,
  isWriting = false,
  items,
  place = null,
  textUse = "show",
}: {
  curriculum: string;
  isWriting?: boolean;
  items: readonly { code: string | null; id: string }[];
  place?: string | null;
  textUse?: "own-words" | "show";
}): Promise<void> {
  await loadCurriculum({
    framework: {
      credit: null,
      id: curriculum,
      language: "en",
      license: null,
      name: "Test curriculum",
      place,
      publisher: curriculum,
      source: null,
      textUse,
      validFrom: null,
      validTo: null,
      version: "1",
    },
    items: items.map(({ code, id }, order) => ({
      code,
      grades: ["6"],
      id,
      isWriting,
      kind: "standard",
      order,
      otherCodes: [],
      parent: null,
      replacedBy: null,
      shortTitle: `Item ${order + 1}`,
      subjects: ["math"],
      teachable: true,
      text: `What item ${order + 1} asks`,
    })),
  });
}
