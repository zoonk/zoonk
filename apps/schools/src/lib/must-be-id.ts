import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";

/** An address somebody mistyped is a page that isn't there. */
export function mustBeId(id: string): void {
  if (!isUuid(id)) {
    notFound();
  }
}
