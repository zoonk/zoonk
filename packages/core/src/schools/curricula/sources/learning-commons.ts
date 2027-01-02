import { z } from "zod";
import { type Curriculum, type CurriculumFramework, type CurriculumItem } from "../curriculum";
import { JURISDICTIONS, SAYS_SHORT_CODE, WROTE_ITS_SCIENCE } from "./learning-commons-places";

const SUBJECTS: Record<string, string> = {
  "English Language Arts": "english",
  Mathematics: "math",
  Science: "science",
  "Social Studies": "social-studies",
};

/** Wherever these standards are shown, their license wants this: https://www.thecorestandards.org/public-license */
const COMMON_CORE_NOTICE =
  "© Copyright 2010. National Governors Association Center for Best Practices and Council of Chief State School Officers. All rights reserved.";

const frameworkNode = z.object({
  identifier: z.string(),
  properties: z.object({
    academicSubject: z.string(),
    adoptionStatus: z.string().optional(),
    attributionStatement: z.string(),
    author: z.string(),
    dateModified: z.string(),
    inLanguage: z.string(),
    isCurrent: z.string(),
    jurisdiction: z.string(),
    license: z.url(),
    name: z.string(),
  }),
});

type FrameworkNode = z.infer<typeof frameworkNode>;

const itemNode = z.object({
  identifier: z.string(),
  properties: z.object({
    alternateStatementCode: z.string().optional(),
    description: z.string().optional(),
    gradeLevel: z.string().transform((list) => z.array(z.string()).parse(JSON.parse(list))),
    jurisdiction: z.string(),
    name: z.string().optional(),
    normalizedStatementType: z.string().optional(),
    position: z.coerce.number().default(0),
    statementCode: z.string().optional(),
    statementType: z.string().optional(),
  }),
});

type ItemNode = z.infer<typeof itemNode>;

const childLink = z.object({
  label: z.literal("hasChild"),
  source_identifier: z.string(),
  target_identifier: z.string(),
});

type Graph = {
  children: Map<string, string[]>;
  frameworks: FrameworkNode[];
  items: Map<string, ItemNode>;
};

function getPlace(jurisdiction: string): string {
  const place = JURISDICTIONS[jurisdiction];

  if (!place) {
    throw new Error(`Learning Commons names a jurisdiction we don't know: ${jurisdiction}`);
  }

  return place;
}

/** The file also holds pending, retired and draft frameworks, and skills no school subject teaches. */
function isTaught({ properties }: FrameworkNode): boolean {
  return (
    properties.isCurrent === "true" &&
    properties.adoptionStatus !== "Draft" &&
    SUBJECTS[properties.academicSubject] !== undefined
  );
}

type OpenLines = (file: "nodes" | "relationships") => AsyncIterable<string>;

async function readGraph({
  openLines,
  places,
}: {
  openLines: OpenLines;
  places: ReadonlySet<string> | null;
}): Promise<Graph> {
  const graph: Graph = { children: new Map(), frameworks: [], items: new Map() };
  const isWanted = (jurisdiction: string) => !places || places.has(getPlace(jurisdiction));

  for await (const line of openLines("nodes")) {
    if (line.includes('"labels":["StandardsFrameworkItem"]')) {
      const item = itemNode.parse(JSON.parse(line));

      if (isWanted(item.properties.jurisdiction)) {
        graph.items.set(item.identifier, item);
      }
    } else if (line.includes('"labels":["StandardsFramework"]')) {
      const framework = frameworkNode.parse(JSON.parse(line));

      if (isTaught(framework) && isWanted(framework.properties.jurisdiction)) {
        graph.frameworks.push(framework);
      }
    }
  }

  for await (const line of openLines("relationships")) {
    if (line.includes('"label":"hasChild"')) {
      const { source_identifier: parent, target_identifier: child } = childLink.parse(
        JSON.parse(line),
      );

      if (graph.items.has(child)) {
        graph.children.set(parent, [...(graph.children.get(parent) ?? []), child]);
      }
    }
  }

  return graph;
}

function cleanText(text: string | undefined): string | null {
  return (
    text
      ?.replaceAll(/<[^<>]+>/gu, " ")
      .replaceAll(/\s+/gu, " ")
      .trim() || null
  );
}

/** What a state calls its strand of writing: "Writing Standards", "Composition - Grade 7", "Strand 3: Writing". */
const WRITING_STRAND =
  /^\W*(?:(?:strand|standard) \d+:\W*)?(?:(?:communicating through|creative|practical|technical and workplace) )?(?:composition|writing)\b/iu;

/** Letters, spelling and handwriting, wherever they sit. */
const FOUNDATIONS = /foundation/iu;

/** Whether what's under a heading asks for writing. One that says nothing about it leaves what's above it. */
function isWritingUnder({ above, node }: { above: boolean; node: ItemNode }): boolean {
  const { description, normalizedStatementType } = node.properties;
  const heading = normalizedStatementType === "Standard" ? null : cleanText(description);

  if (heading === null) {
    return above;
  }

  return !FOUNDATIONS.test(heading) && (above || WRITING_STRAND.test(heading));
}

const ONE_GRADE = /^(?:Grade (?<number>\d{1,2})|Kindergarten)$/u;

/**
 * Oregon's mathematics gives every statement of a school the whole school's grades, under a heading that
 * says which one it's for, and carries them all too. Anywhere else the heading has just its own grade, and
 * what's under it can be for more: a statement for grades 6 to 8 hangs from all three.
 */
function readHeadingGrade({ properties }: ItemNode): string | null {
  const found = ONE_GRADE.exec(properties.description ?? "");
  const grade = found && (found.groups?.number ?? "K");
  const isWider = properties.gradeLevel.length > 1;
  return grade && isWider && properties.gradeLevel.includes(grade) ? grade : null;
}

/** What a state writes where a grade has nothing to teach: "Blank", "Begins in grade 4", "Not applicable for literature". */
const HOLDS_A_PLACE =
  /^(?:\*[^*]+\*\s*)?\(?(?:(?:intentionally )?blank|(?:benchmarks? )?begins? (?:in|at) grades? [\d–-]+|not applicable(?: (?:as|for|in|to) [^.]{1,40})?|mastered in [^.]{1,20}|no benchmark at this grade level|standard not addressed at this grade|there is not a grade \d+ standard for this concept\..*|[\w ]+ standard is met in [^*]+)\.?[*)]?$/iu;

function toItem({
  grade,
  isWriting,
  node,
  order,
  parent,
  place,
  subject,
}: {
  /** The one its heading names. */
  grade: string | null;
  isWriting: boolean;
  node: ItemNode;
  order: number;
  parent: string | null;
  place: string;
  subject: string | undefined;
}): CurriculumItem {
  const { identifier: id, properties } = node;
  const { alternateStatementCode: short, statementCode: long } = properties;

  const codes = (SAYS_SHORT_CODE.has(place) ? [short, long] : [long, short]).filter(
    (code) => code !== undefined,
  );

  const text = cleanText(properties.description) ?? cleanText(properties.name) ?? codes[0] ?? id;

  return {
    code: codes[0] ?? null,
    grades: grade ? [grade] : properties.gradeLevel,
    id,
    ...(isWriting && { isWriting }),
    kind: properties.statementType ?? "Standard",
    order,
    otherCodes: codes.slice(1),
    parent,
    replacedBy: null,
    shortTitle: null,
    subjects: subject ? [subject] : [],
    teachable: properties.normalizedStatementType === "Standard" && !HOLDS_A_PLACE.test(text),
    text,
  };
}

/** A statement can sit in two frameworks, so each one's own tree says what's in it. */
function listItems({ framework, graph }: { framework: FrameworkNode; graph: Graph }) {
  const place = getPlace(framework.properties.jurisdiction);
  const subject = SUBJECTS[framework.properties.academicSubject];
  const items = new Map<string, CurriculumItem>();

  const visit = ({
    grade: above,
    id,
    isWriting: isUnderWriting,
    parent,
  }: {
    grade: string | null;
    id: string;
    isWriting: boolean;
    parent: string | null;
  }) => {
    const children = (graph.children.get(id) ?? [])
      .map((child) => graph.items.get(child))
      .filter((node) => node !== undefined)
      .toSorted((a, b) => a.properties.position - b.properties.position);

    for (const node of children) {
      if (!items.has(node.identifier)) {
        const grade = readHeadingGrade(node) ?? above;
        const isWriting = isWritingUnder({ above: isUnderWriting, node });
        const order = items.size;

        items.set(
          node.identifier,
          toItem({ grade, isWriting, node, order, parent, place, subject }),
        );

        visit({ grade, id: node.identifier, isWriting, parent: node.identifier });
      }
    }
  };

  visit({ grade: null, id: framework.identifier, isWriting: false, parent: null });
  return [...items.values()];
}

/**
 * "Texas Mathematics standards provided by Texas Education Agency available at http://…". That address is the
 * page a person can read, and becomes the link. `caseIdentifierURI` opens data for computers.
 */
function readAttribution(text: string): { source: string | null; statement: string } {
  const found = /^(?<statement>.*) available at (?<source>https?:\/\/\S+?)\.?$/u.exec(text.trim());

  return found?.groups
    ? { source: found.groups.source ?? null, statement: `${found.groups.statement}.` }
    : { source: null, statement: text };
}

function toFramework({ identifier, properties }: FrameworkNode): CurriculumFramework {
  const place = getPlace(properties.jurisdiction);
  const mayShow = properties.academicSubject !== "Science" || WROTE_ITS_SCIENCE.has(place);
  const { source, statement } = readAttribution(properties.attributionStatement);

  return {
    credit: [
      ...(properties.name.includes("Common Core") ? [COMMON_CORE_NOTICE] : []),
      statement,
    ].join(" "),
    id: identifier,
    language: properties.inLanguage,
    license: properties.license,
    name: properties.name,
    place,
    publisher: properties.author,
    source,
    textUse: mayShow ? "show" : "own-words",
    validFrom: null,
    validTo: null,
    version: properties.dateModified,
  };
}

/**
 * The US states' standards from Learning Commons (CC BY 4.0), one framework at a time, for the given
 * places or for all of them: https://docs.learningcommons.org/knowledge-graph/using-knowledge-graph/local-files
 * `openLines` opens a file only when it's called: Node's readline drops the lines it reads before
 * someone listens.
 */
export async function* readLearningCommons({
  openLines,
  places = null,
}: {
  openLines: OpenLines;
  places?: ReadonlySet<string> | null;
}): AsyncGenerator<Curriculum> {
  const graph = await readGraph({ openLines, places });

  for (const framework of graph.frameworks) {
    yield { framework: toFramework(framework), items: listItems({ framework, graph }) };
  }
}
