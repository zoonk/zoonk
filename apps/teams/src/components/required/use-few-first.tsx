import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Enough to see what a line says, and all of them to find the one that's wrong. */
const FEW = 5;

/** The first of a training's records, with the button that shows the rest. */
export function useFewFirst<Item>(records: readonly Item[]): {
  button: React.ReactNode;
  shown: readonly Item[];
} {
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);

  if (isWhole || records.length <= FEW) {
    return { button: null, shown: records };
  }

  return {
    button: (
      <Button className="self-start" onClick={() => setIsWhole(true)} variant="outline">
        {t({
          description: "A button. Shows every record of a training, not only the first ones.",
          message: "Show all {count, number}",
          values: { count: records.length },
        })}
      </Button>
    ),
    shown: records.slice(0, FEW),
  };
}
