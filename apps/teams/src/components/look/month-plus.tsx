import { PlusIcon } from "lucide-react";
import { type Opens, OpensBox } from "./opens";

/** On the road between two stops, where one more would go (`MonthStop`'s `plus`). */
export function MonthPlus({ label, open }: { label: string; open: Opens }) {
  return (
    <span
      className="absolute inset-s-3 bottom-1.5 z-2 flex @3xl/road:inset-s-full @3xl/road:top-5 @3xl/road:bottom-auto @3xl/road:-translate-x-1/2"
      data-slot="month-plus"
    >
      <OpensBox
        className="bg-background text-muted-foreground hover:text-foreground ring-input hit-area relative grid size-6 place-items-center rounded-full ring-1"
        open={open}
      >
        <PlusIcon aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{label}</span>
      </OpensBox>
    </span>
  );
}
