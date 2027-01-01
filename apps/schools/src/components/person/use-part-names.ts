import { type PersonPart } from "@/lib/person-paths";
import { useExtracted } from "next-intl";

/** What each part of a person's page is called: on its door, in the menu and as its own title. */
export function usePartNames(): Record<PersonPart, string> {
  const t = useExtracted();

  return {
    ai: t("Artificial intelligence"),
    can: t("What each one can do"),
    class: t("Class"),
    contacts: t({
      description: "Opens the phones and emails of somebody at a school.",
      message: "Phone and email",
    }),
    days: t({ description: "Opens the days a student was away or late.", message: "Days away" }),
    details: t({
      description: "Opens somebody's name, birth date, numbers and address.",
      message: "Name and details",
    }),
    family: t("Family"),
    health: t({ description: "A section about a student's health.", message: "Health" }),
    jobs: t({ description: "Over someone's jobs at a school.", message: "What they do here" }),
    notes: t({
      description: "[about-a-student] Opens what teachers wrote about a student.",
      message: "Notes",
    }),
    records: t("Their records"),
    twin: t({
      description: "Somebody was added to a school twice. Opens where the two are made one.",
      message: "Added twice",
    }),
    work: t({
      description: "[class-work] How a student does in what they were given.",
      id: "classWork",
      message: "Work",
    }),
  };
}
