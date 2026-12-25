/** The class a role is in, whether it's for all of it or for one of its subjects. */
export const ROLE_CLASS = {
  classSubject: { columns: {}, with: { schoolClass: { columns: { name: true } } } },
  schoolClass: { columns: { name: true } },
} as const;

type InClass = {
  classSubject: { schoolClass: { name: string } } | null;
  schoolClass: { name: string } | null;
};

/** Null for a role in the whole school. */
export function getClassName({ classSubject, schoolClass }: InClass): string | null {
  return schoolClass?.name ?? classSubject?.schoolClass.name ?? null;
}
