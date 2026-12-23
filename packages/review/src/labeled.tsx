import { type LucideIcon } from "lucide-react";

export function Note({ children, icon: Icon }: { children: React.ReactNode; icon: LucideIcon }) {
  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function Labeled({ children, label }: { children: React.ReactNode; label: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <h3 className="text-muted-foreground text-xs">{label}</h3>}
      {children}
    </div>
  );
}
