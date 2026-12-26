import { type PrintedField } from "@zoonk/core/requirements/certificate-fields";
import { useExtracted, useFormatter } from "next-intl";

/** What a certificate calls each thing a law may want on it. */
export function useCertificateLabels() {
  const t = useExtracted();

  return {
    hours: t({ description: "Label: how long a training takes.", message: "Hours of study" }),
    instructorQualifications: t({
      description:
        "Label of a field: what lets somebody answer for a safety training, such as an engineer's registration.",
      message: "Profession and registration",
    }),
    instructors: t({
      description: "Label of a field: the person who taught a training in a room.",
      message: "Taught by",
    }),
    jobTitle: t({
      description:
        "Label of a field and on a certificate: the job of the people in a training, such as “Nurse”.",
      message: "Works as",
    }),
    place: t({
      description: "Label of a field: the room or address where a training happened.",
      message: "Taught at",
    }),
  } satisfies Partial<Record<PrintedField, string>>;
}

/** By name, what its law wants on a certificate and nobody said. */
export function useMissingFields(): (missing: readonly PrintedField[]) => string {
  const labels: Partial<Record<PrintedField, string>> = useCertificateLabels();
  const format = useFormatter();
  return (missing) => format.list(missing.flatMap((field) => labels[field] ?? []));
}

/** Who taught it, with what lets them where the law wants that said. */
export function nameTeacher({
  by,
  qualification,
}: {
  by: string | null;
  qualification: string | null;
}): string | null {
  return by && [by, qualification].filter(Boolean).join(", ");
}
