import { cn } from "@zoonk/ui/lib/utils";

export const NOT_FOUND_BUDDY_CLASS = "[--buddy-height:8rem]";

/** The room the buddy takes, empty until it's known which buddy. */
export function NotFoundBuddyRoom() {
  return (
    <span aria-hidden="true" className={cn(NOT_FOUND_BUDDY_CLASS, "block h-(--buddy-height)")} />
  );
}
