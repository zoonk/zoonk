import { type PersonPart } from "@/lib/person-paths";
import { usePartNames } from "./use-part-names";

export function PartTitle({ part }: { part: PersonPart }) {
  return usePartNames()[part];
}
