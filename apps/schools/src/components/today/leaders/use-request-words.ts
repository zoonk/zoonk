import { type seeFamilyRequests } from "@zoonk/core/schools/families/family-people";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type FamilyRequest = z.output<typeof seeFamilyRequests.output>[number];

/** What a family asks the school to change about their child, as the question it is. */
export function useRequestWords() {
  const t = useExtracted();

  return (request: FamilyRequest): string => {
    const { child } = request;

    if (request.what === "alert") {
      return t({
        description:
          "A parent says something is wrong or missing in what the school knows about a child's health.",
        message: "Change what everyone knows about {child}’s health?",
        values: { child },
      });
    }

    return request.what === "add"
      ? t({
          description: "A family asks the office to let another adult pick a child up.",
          message: "Can {name} pick up {child}?",
          values: { child, name: request.name },
        })
      : t({
          description: "A family asks the office to take an adult off a child.",
          message: "Take {name} off {child}?",
          values: { child, name: request.name },
        });
  };
}
