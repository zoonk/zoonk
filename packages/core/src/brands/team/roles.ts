import { z } from "zod";

const ROLES = ["member", "admin", "owner"] as const;

/** Members read, propose and edit; admins also approve and export; owners also handle money, the domain and the team. */
export const brandRoleSchema = z.enum(ROLES);

export type BrandRole = z.infer<typeof brandRoleSchema>;

export function readBrandRole(value: string): BrandRole | null {
  return brandRoleSchema.safeParse(value).data ?? null;
}

export function holdsRole(held: BrandRole, needed: BrandRole): boolean {
  return ROLES.indexOf(held) >= ROLES.indexOf(needed);
}
