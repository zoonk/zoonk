import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { listCapabilities } from "@zoonk/core/brands/capabilities/registry";
import { type CompanyProduct } from "@zoonk/core/companies/get-company-editor";
import { z } from "zod";
import { readInputFields } from "../../src/lib/brand-tools/input-fields";
import { toShape } from "./request-shape";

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
    method,
    options: isNested ? [] : inputs.filter((option) => !named.includes(option)),
    path,
    /** Nested, so it comes from a file, written like this. */
    request: isNested ? toShape(z.toJSONSchema(z.object(input.shape), { io: "input" })) : null,
    summary,
  };
}

const GROUPS = { brands: "brand", teams: "team" } as const satisfies Record<CompanyProduct, string>;

/** What `zoonk brand` or `zoonk team` can do. The command line has no dependencies, so it reads this copy. */
export function createCliManifest(product: CompanyProduct) {
  const capabilities = listCapabilities(product);
  const commandOf = new Map(capabilities.map(({ command, name }) => [name, command]));

  // A description names other tools, which are commands here.
  const sayCommands = (text: string) =>
    text.replaceAll(/[a-z]+(?:_[a-z]+)+/gu, (name) => {
      const command = commandOf.get(name);

      if (!command) {
        throw new Error(`No tool of ${product} is called ${name}, which a description names.`);
      }

      return `\`zoonk ${GROUPS[product]} ${command}\``;
    });

  return capabilities.map((capability) => {
    const { description, options, request, ...command } = toCommand(capability);

    return {
      ...command,
      description: sayCommands(description),
      options: options.map(({ about, ...option }) => ({
        ...option,
        ...(about && { about: sayCommands(about) }),
      })),
      request: request && sayCommands(request),
    };
  });
}
