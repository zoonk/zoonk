/** The steps that open a school, each about the school in its address and never the one open now. */
export function getSetupPath(schoolId: string, step?: "agreement" | "people" | "students") {
  return step ? (`/setup/${schoolId}/${step}` as const) : (`/setup/${schoolId}` as const);
}

export function getFoundPath({ importId, schoolId }: { importId: string; schoolId: string }) {
  return `/setup/${schoolId}/people/${importId}` as const;
}
