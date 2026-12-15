import { Button } from "@zoonk/ui/components/button";

/**
 * A step's quiet way around what it asks ("I can't talk now"), on the column's edge under the step.
 * Disabled, it keeps its room, so what sits under it doesn't move when a verdict arrives.
 */
export function StepWayOut({
  children,
  disabled,
  icon,
  label,
  onClick,
}: {
  children: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  label?: string;
  onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      className="min-h-control h-auto w-fit max-w-full py-2 whitespace-normal disabled:invisible"
      data-slot="step-way-out"
      disabled={disabled}
      onClick={onClick}
      size="lg"
      type="button"
      variant="outline"
    >
      {icon}
      {children}
    </Button>
  );
}
