import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { BRAND_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";

function toRow({ command, method, name, path, summary }: BrandCapability): string {
  const address = `${method} ${path}`.trim();
  return `| ${summary} | \`${name}\` | \`brand ${command}\` | \`${address}\` |`;
}

function toTable(effect: BrandCapability["effect"]): string {
  return [
    "| | Tool | Command | API |",
    "| --- | --- | --- | --- |",
    ...BRAND_CAPABILITIES.filter((capability) => capability.effect === effect).map((capability) =>
      toRow(capability),
    ),
  ].join("\n");
}

/** The guide's page of everything a tool can do, so it never falls behind. */
export function createToolsDoc(): string {
  return `# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (\`npx zoonk\`) and the [API](/docs/api), after \`/v1/companies/{company}\`.

## Read

${toTable("read")}

## Suggest

Nothing here changes your page or your bill. A person [approves it first](/docs/approving), with a passkey.

${toTable("propose")}

What can change: your page's words, topics, products and what people do with them, courses, chapters, lessons and their screens, practice questions, documents, job openings, and your company's name, color, languages and social links. \`describe_changes\` says how.
`;
}
