import { Button } from "@zoonk/ui/components/button";
import { PlusIcon, XIcon } from "lucide-react";

/** Takes one line off a scale. `label` says which. */
export function RemoveLine({
  disabled,
  label,
  onRemove,
}: {
  disabled?: boolean;
  label: string;
  onRemove: () => void;
}) {
  return (
    <Button
      aria-label={label}
      disabled={disabled}
      edge="end"
      onClick={onRemove}
      size="icon-sm"
      variant="ghost"
    >
      <XIcon aria-hidden="true" />
    </Button>
  );
}

export function AddLine({ children, onAdd }: { children: string; onAdd: () => void }) {
  return (
    <Button
      className="self-start"
      icon={<PlusIcon aria-hidden="true" />}
      onClick={onAdd}
      size="sm"
      variant="outline"
    >
      {children}
    </Button>
  );
}
