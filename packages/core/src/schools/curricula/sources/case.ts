import { z } from "zod";
import { type Curriculum, type CurriculumFramework, type CurriculumItem } from "../curriculum";

const link = z.object({ identifier: z.string() });

/** A CASE 1.0 CFPackage: https://www.imsglobal.org/spec/case/v1p0 */
export const casePackageSchema = z.object({
  CFAssociations: z
    .array(
      z.object({
        associationType: z.string(),
        destinationNodeURI: link,
        originNodeURI: link,
        sequenceNumber: z.number().optional(),
      }),
    )
    .default([]),
  CFDocument: z.object({
    creator: z.string(),
    identifier: z.string(),
    language: z.string().optional(),
    lastChangeDateTime: z.string(),
    licenseURI: z.object({ uri: z.url() }).optional(),
    officialSourceURL: z.url().optional(),
    publisher: z.string().optional(),
    statusEndDate: z.iso.date().optional(),
    statusStartDate: z.iso.date().optional(),
    title: z.string(),
    version: z.string().optional(),
  }),
  CFItems: z.array(
    z.object({
      CFItemType: z.string().optional(),
      educationLevel: z.array(z.string()).optional(),
      fullStatement: z.string(),
      humanCodingScheme: z.string().optional(),
      identifier: z.string(),
    }),
  ),
});
type CasePackage = z.infer<typeof casePackageSchema>;

/** CASE writes grades as CEDS does: "KG", "05". */
function toGradeKey(level: string): string {
  return level === "KG" ? "K" : level.replace(/^0(?=\d)/u, "");
}

function findRelations({ CFAssociations: associations }: CasePackage) {
  const parents = associations
    .filter(({ associationType }) => associationType === "isChildOf")
    .toSorted((a, b) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));

  const replaced = associations.filter(({ associationType }) => associationType === "replacedBy");

  return {
    childrenOf: Map.groupBy(parents, ({ destinationNodeURI }) => destinationNodeURI.identifier),
    replacedBy: new Map(
      replaced.map((entry) => [
        entry.originNodeURI.identifier,
        entry.destinationNodeURI.identifier,
      ]),
    ),
  };
}

/**
 * Any CASE file, as a school or a publisher sends it. An item with no grade takes its heading's.
 * CASE doesn't say which items are headings: those are the kinds that always have children.
 */
export function readCase({
  file,
  place,
  subjects,
  textUse,
}: {
  file: CasePackage;
  place: string | null;
  subjects: string[];
  textUse: CurriculumFramework["textUse"];
}): Curriculum {
  const { CFDocument: document } = file;
  const { childrenOf, replacedBy } = findRelations(file);
  const statements = new Map(file.CFItems.map((item) => [item.identifier, item]));
  const items = new Map<string, CurriculumItem>();

  const taughtKinds = new Set(
    file.CFItems.filter(({ identifier }) => !childrenOf.has(identifier)).map(
      ({ CFItemType: kind }) => kind,
    ),
  );

  const visit = ({
    grades,
    id,
    parent,
  }: {
    grades: string[];
    id: string;
    parent: string | null;
  }) => {
    for (const { originNodeURI } of childrenOf.get(id) ?? []) {
      const child = statements.get(originNodeURI.identifier);

      if (child && !items.has(child.identifier)) {
        const own = child.educationLevel?.map(toGradeKey) ?? grades;

        items.set(child.identifier, {
          code: child.humanCodingScheme ?? null,
          grades: own,
          id: child.identifier,
          kind: child.CFItemType ?? "Standard",
          order: items.size,
          otherCodes: [],
          parent,
          replacedBy: replacedBy.get(child.identifier) ?? null,
          shortTitle: null,
          subjects,
          teachable: taughtKinds.has(child.CFItemType),
          text: child.fullStatement.trim(),
        });

        visit({ grades: own, id: child.identifier, parent: child.identifier });
      }
    }
  };

  visit({ grades: [], id: document.identifier, parent: null });

  return {
    framework: {
      credit: null,
      id: document.identifier,
      language: document.language ?? "en",
      license: document.licenseURI?.uri ?? null,
      name: document.title,
      place,
      publisher: document.publisher ?? document.creator,
      source: document.officialSourceURL ?? null,
      textUse,
      validFrom: document.statusStartDate ?? null,
      validTo: document.statusEndDate ?? null,
      version: document.version ?? document.lastChangeDateTime.slice(0, "YYYY-MM-DD".length),
    },
    items: [...items.values()],
  };
}
