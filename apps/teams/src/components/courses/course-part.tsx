import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** In a course's list: the way to add a part it doesn't have. */
export function AddPartRow({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <ListRowButton chevron={false} onClick={onClick}>
      <ListRowLeading>
        <PlusIcon aria-hidden="true" className="text-muted-foreground size-4" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** In a part's sheet: one of the things it can be. */
export function PickPartRow({
  busy,
  icon,
  onPick,
  title,
}: {
  busy: boolean;
  icon: React.ReactNode;
  onPick: () => void;
  title: string;
}) {
  return (
    <ListRowButton chevron={false} disabled={busy} onClick={onPick}>
      <ListRowIcon>{icon}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** At the end of a part's sheet, once the course has it. */
export function TakeOutFooter({
  variant = "outline",
  ...props
}: Pick<React.ComponentProps<typeof Button>, "busy" | "disabled" | "onClick" | "variant">) {
  const t = useExtracted();

  return (
    <DrawerFooter>
      <Button {...props} className="flex-1" size="lg" variant={variant}>
        {t({ description: "A button. Takes a part out of a course.", message: "Take it out" })}
      </Button>
    </DrawerFooter>
  );
}
