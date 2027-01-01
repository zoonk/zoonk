import { loadCurriculum } from "../curricula/load-curriculum";

/** Items for math, of grade 6 unless they say another, under a publisher of their own, all about writing or none. */
export async function loadTestCurriculum({
  curriculum,
  isWriting = false,
  items,
  place = null,
  textUse = "show",
}: {
  curriculum: string;
  isWriting?: boolean;
  items: readonly { code: string | null; grade?: string; id: string }[];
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
    items: items.map(({ code, grade = "6", id }, order) => ({
      code,
      grades: [grade],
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
