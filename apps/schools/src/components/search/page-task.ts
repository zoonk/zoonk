import { type LucideIcon } from "lucide-react";

export type PageTask = {
  href: string;
  icon: LucideIcon;
  id: string;
  /** The sidebar lists it too, so it's there before anybody types. */
  isPlace: boolean;
  label: string;
  words: string;
};

export type OtherPage = Omit<PageTask, "isPlace">;
