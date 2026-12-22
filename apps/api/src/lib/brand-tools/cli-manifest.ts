import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { BRAND_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";
import { z } from "zod";

const OPTION_TYPES = ["boolean", "integer", "string"] as const;

type OptionType = (typeof OPTION_TYPES)[number];

function readType(type: unknown): OptionType | null {
  return OPTION_TYPES.find((known) => known === type) ?? null;
}

function toCommand({ command, description, input, method, path }: BrandCapability) {
  const schema = z.toJSONSchema(input, { io: "input" });

  const inputs = Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    const {
      default: fallback,
      description: about,
      enum: choices,
      type,
    } = typeof property === "object" ? property : {};

    const known = readType(type);

    return known
      ? [
          {
            ...(about && { about }),
            ...(choices && { choices }),
            ...(fallback !== undefined && { fallback }),
            name,
            type: known,
          },
        ]
      : [];
  });

  const named = inputs.filter(({ name }) => path.includes(`{${name}}`));

  return {
    arguments: named.map(({ name }) => name),
    command,
    description,
    /** Its request is nested, so it comes from a file. */
    file: inputs.length < Object.keys(schema.properties ?? {}).length,
    method,
    options: inputs.filter((option) => !named.includes(option)),
    path,
  };
}

/** What `zoonk brand` can do. The command line has no dependencies, so it reads this copy. */
export function createCliManifest() {
  return BRAND_CAPABILITIES.map((capability) => toCommand(capability));
}
