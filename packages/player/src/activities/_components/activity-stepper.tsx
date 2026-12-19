import { Button } from "@zoonk/ui/components/button";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function ActivityStepper({
  label,
  children,
  decrease,
  increase,
}: {
  label: string;
  children: string;
  decrease?: () => void;
  increase?: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex max-w-full items-center rounded-xl border">
      <Button
        aria-label={t("Decrease {label}", { label })}
        disabled={!decrease}
        icon={<MinusIcon />}
        size="icon"
        variant="ghost"
        onClick={decrease}
      />
      <output aria-label={label} className="min-w-20 px-1 text-center font-medium wrap-anywhere">
        {children}
      </output>
      <Button
        aria-label={t("Increase {label}", { label })}
        disabled={!increase}
        icon={<PlusIcon />}
        size="icon"
        variant="ghost"
        onClick={increase}
      />
    </div>
  );
}
