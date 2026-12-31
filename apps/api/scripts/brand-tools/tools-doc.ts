import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { type CompanyProduct } from "@zoonk/core/companies/get-company-editor";

/** What each product's page says around its two lists. */
const WORDS = {
  brands: {
    changes:
      "What can change: your page's words, topics, products and what people do with them, courses, chapters, lessons and their screens, practice questions, documents, job openings, and your company's name, color, languages and social links. `describe_changes` says how.",
    group: "brand",
    suggest:
      "Nothing here changes your page or your bill. A person [approves it first](/docs/approving), with a passkey.",
  },
  teams: {
    changes:
      "What can change: courses, chapters, lessons and their screens, and the questions asked later. `describe_changes` says how. `ask_for_team` is for the rest: giving something to a team, a first month for new people, a conversation to practice, or a message to whoever still has something to do.",
    group: "team",
    suggest:
      "Nothing here gives anybody anything. A person [approves it first](/docs/approving), with a passkey.",
  },
} as const satisfies Record<CompanyProduct, object>;

/** The guide's page of everything a tool can do, so it never falls behind. */
export function createToolsDoc(product: CompanyProduct): string {
  const { changes, group, suggest } = WORDS[product];

  const toRow = ({ command, method, name, path, summary }: BrandCapability) =>
    `| ${summary} | \`${name}\` | \`${group} ${command}\` | \`${`${method} ${path}`.trim()}\` |`;

  const toTable = (effect: BrandCapability["effect"]) =>
    [
      "| | Tool | Command | API |",
      "| --- | --- | --- | --- |",
      ...listCapabilities(product)
        .filter((capability) => capability.effect === effect)
        .map((capability) => toRow(capability)),
    ].join("\n");

  return `# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (\`npx zoonk\`) and the [API](/docs/api), after \`/v1/companies/{company}\`.

## Read

${toTable("read")}

## Suggest

${suggest}

${toTable("propose")}

${changes}
`;
}
