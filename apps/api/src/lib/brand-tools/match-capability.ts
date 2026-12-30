import { type BrandCapability } from "@zoonk/core/brands/capabilities/define-capability";
import { BRAND_CAPABILITIES, UPLOAD_CAPABILITIES } from "@zoonk/core/brands/capabilities/registry";

type Match = { capability: BrandCapability; named: Record<string, string> };

function readNamed(path: string, segments: readonly string[]): Record<string, string> | null {
  const parts = path.split("/").filter(Boolean);

  if (parts.length !== segments.length) {
    return null;
  }

  const pairs = parts.map((part, index) => {
    const value = segments[index] ?? "";
    const name = /^\{(?<name>\w+)\}$/u.exec(part)?.groups?.name;
    return { fits: name !== undefined || part === value, name, value };
  });

  return pairs.every(({ fits }) => fits)
    ? Object.fromEntries(pairs.flatMap(({ name, value }) => (name ? [[name, value]] : [])))
    : null;
}

/** The capability at this address, with the inputs the address itself names. */
export function matchCapability({
  method,
  segments,
}: {
  method: string;
  /** What follows `/v1/companies/{company}`. */
  segments: readonly string[];
}): Match | null {
  const matches = [...BRAND_CAPABILITIES, ...UPLOAD_CAPABILITIES].flatMap((capability) => {
    const named = capability.method === method ? readNamed(capability.path, segments) : null;
    return named ? [{ capability, named }] : [];
  });

  return matches[0] ?? null;
}
