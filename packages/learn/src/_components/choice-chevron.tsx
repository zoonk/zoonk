import { Button } from "@zoonk/ui/components/button";
import { ChevronDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Opens a `ChoicePicker` beside the value it changes. `label` is what the choice sets. */
export function ChoiceChevron({ label, ...props }: { label: string }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t("Edit {field}", { field: label })}
      className="text-muted-foreground -my-2 shrink-0"
      edge="end"
      size="icon"
      variant="ghost"
      {...props}
    >
      <ChevronDownIcon aria-hidden="true" />
    </Button>
  );
}
