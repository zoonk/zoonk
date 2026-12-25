import { ListRowButton } from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerPopup, DrawerTitle, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { type ComponentProps } from "react";

/** A student's row, which opens what a teacher can do for them. */
export function StudentRowSheet({
  children,
  onOpenChange,
  open,
  opensOnField,
  row,
  title,
}: Pick<ComponentProps<typeof DrawerPopup>, "opensOnField"> & {
  children: React.ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  row: React.ReactNode;
  title: string;
}) {
  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerTrigger render={<ListRowButton className="min-w-0 flex-1">{row}</ListRowButton>} />
      <DrawerPopup opensOnField={opensOnField}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        {children}
      </DrawerPopup>
    </Drawer>
  );
}
