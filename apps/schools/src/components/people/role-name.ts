import { useExtracted } from "next-intl";

/** What someone does at a school, in the reader's words. A job the school named stays as it's written. */
export function useRoleName() {
  const t = useExtracted();

  const names: Partial<Record<string, string>> = {
    colleague: t({
      description: "Another adult at the school, whom a teacher's students can ask for.",
      message: "Colleague",
    }),
    coordinator: t({ description: "A job at a school.", message: "Coordinator" }),
    counselor: t({ description: "A job at a school.", message: "Counselor" }),
    finance: t({ description: "A job at a school: who handles its money.", message: "Finance" }),
    office: t({ description: "A job at a school: its front office.", message: "Office" }),
    principal: t({ description: "A job at a school.", message: "Principal" }),
    substitute: t({ description: "A job at a school.", message: "Substitute" }),
    teacher: t({ description: "A job at a school.", message: "Teacher" }),
    teacherAlone: t({ description: "A job at a school.", message: "Teacher" }),
    townOffice: t({ description: "A job over a town's schools.", message: "Education office" }),
  };

  return (role: string): string => names[role] ?? role;
}

/** Who an adult is to a child. A word the school wrote itself stays as it is. */
export function useRelationName() {
  const t = useExtracted();

  const names: Partial<Record<string, string>> = {
    aunt: t("Aunt"),
    father: t("Father"),
    grandfather: t("Grandfather"),
    grandmother: t("Grandmother"),
    guardian: t({ description: "An adult who answers for a child.", message: "Guardian" }),
    mother: t("Mother"),
    uncle: t("Uncle"),
  };

  return (relation: string): string => names[relation] ?? relation;
}
