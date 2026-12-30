import { Button } from "@zoonk/ui/components/button";
import { BoldIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Makes what's selected in a line bold, without taking the selection from it. */
export function BoldButton({
  isBold,
  ...button
}: Pick<React.ComponentProps<typeof Button>, "onClick" | "size" | "variant"> & {
  isBold: boolean;
}) {
  const t = useExtracted();

  return (
    <Button
      {...button}
      aria-label={t({ description: "Makes the selected words bold.", message: "Bold" })}
      aria-pressed={isBold}
      className="aria-pressed:bg-muted"
      onMouseDown={(event) => event.preventDefault()}
    >
      <BoldIcon aria-hidden="true" />
    </Button>
  );
}
