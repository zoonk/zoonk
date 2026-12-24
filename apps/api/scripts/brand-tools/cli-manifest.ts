import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { type CompanyProduct } from "@zoonk/core/companies/get-company-editor";
import { readInputFields } from "../../src/lib/brand-tools/input-fields";

const OPTION_TYPES = ["boolean", "integer", "string"] as const;

type OptionType = (typeof OPTION_TYPES)[number];

function readType(type: unknown): OptionType | null {
  return OPTION_TYPES.find((known) => known === type) ?? null;
}

function toCommand({ command, description, input, method, path, summary }: BrandCapability) {
  const fields = readInputFields(input);

  const inputs = fields.flatMap(({ name, schema }) => {
    const { default: fallback, description: about, enum: choices } = schema;
    const type = readType(schema.type);

    return type
      ? [
          {
            ...(about && { about }),
            ...(choices && { choices }),
            ...(fallback !== undefined && { fallback }),
            name,
            type,
          },
        ]
      : [];
  });

  const isNested = inputs.length < fields.length;
  const named = inputs.filter(({ name }) => path.includes(`{${name}}`));

  return {
    arguments: named.map(({ name }) => name),
    command,
    description,
    /** Its request is nested, so it comes from a file. */
    file: isNested,
    method,
    options: isNested ? [] : inputs.filter((option) => !named.includes(option)),
    path,
    summary,
  };
}

/** What `zoonk brand` or `zoonk team` can do. The command line has no dependencies, so it reads this copy. */
export function createCliManifest(product: CompanyProduct) {
  return listCapabilities(product).map((capability) => toCommand(capability));
}
