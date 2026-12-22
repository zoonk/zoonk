import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { cn } from "@zoonk/ui/lib/utils";

/** A locked certificate's column: the page top's bar lies on the field and draws no strip of its own. */
export const CERTIFICATE_TOP_CLASS = cn(
  PUBLIC_CONTAINER_CLASS,
  "pb-14 [--page-gutter:--spacing(4)] sm:pb-16 sm:[--page-gutter:--spacing(6)] lg:[--page-gutter:--spacing(8)]",
  "**:data-[slot=page-top-bar]:bg-transparent",
);
