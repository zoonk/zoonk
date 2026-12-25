import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";

const START_CONTROL_CLASS = "px-5";

export function getStartControlClassName(className?: string) {
  return cn(buttonVariants({ size: "lg" }), START_CONTROL_CLASS, className);
}

export function getSecondaryStartControlClassName() {
  return cn(buttonVariants({ size: "lg", variant: "outline" }), START_CONTROL_CLASS);
}
