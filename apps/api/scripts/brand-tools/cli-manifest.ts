import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { BRAND_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";
import { readInputFields } from "../../src/lib/brand-tools/input-fields";

const OPTION_TYPES = ["boolean", "integer", "string"] as const;

type OptionType = (typeof OPTION_TYPES)[number];

function readType(type: unknown): OptionType | null {
  return OPTION_TYPES.find((known) => known === type) ?? null;
}

function toCommand({
  command,
  description,
  fileInputs,
  input,
  method,
  path,
  summary,
}: BrandCapability) {
  // A chat's own files, which a command line has none of.
  const fields = readInputFields(input).filter(({ name }) => !fileInputs.includes(name));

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

/** What `zoonk brand` can do. The command line has no dependencies, so it reads this copy. */
export function createCliManifest() {
  return BRAND_CAPABILITIES.map((capability) => toCommand(capability));
}
