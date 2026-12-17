"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { ListRowButton } from "./list-group";
import { SheetHeader } from "./sheet-header";
import { TaskHeaderAction } from "./task-header";
import { TASK_OPTION_CLASS } from "./task-layout";

type Trigger = "bar" | "link" | "option" | "row" | "secondary" | "section" | "small" | "tag";

const TRIGGER: Record<Trigger, React.ReactElement> = {
  bar: <TaskHeaderAction />,
  link: <Button className="self-start" variant="link" />,
  option: <Button className={TASK_OPTION_CLASS} size="xl" variant="ghost" />,
  row: <ListRowButton />,
  secondary: <Button className="shrink-0" size="xl" variant="outline" />,
  section: (
    <button
      className="-mx-bleed px-bleed hover:bg-muted/70 active:bg-muted held-pressed:bg-muted focus-visible:ring-ring/50 -my-2 flex flex-col gap-3 rounded-xl py-2 text-left transition-colors outline-none focus-visible:ring-[3px]"
      type="button"
    />
  ),
  small: <Button className="shrink-0 self-start" size="sm" variant="outline" />,
  tag: (
    <button
      className="hit-area text-muted-foreground decoration-faint held-pressed:text-foreground held-pressed:decoration-foreground focus-visible:ring-ring/50 relative self-start justify-self-start rounded-md text-xs underline decoration-dotted underline-offset-2 outline-none focus-visible:ring-[3px]"
      type="button"
    />
  ),
};

export function DetailsDrawer({
  children,
  footer,
  label,
  title,
  trigger = "option",
}: {
  children: React.ReactNode;
  /** The sheet's one action, in its bar, such as Subscribe under what a plan allows. */
  footer?: React.ReactNode;
  label: React.ReactNode;
  title: string;
  trigger?: Trigger;
}) {
  return (
    <Drawer>
      <DrawerTrigger render={TRIGGER[trigger]}>{label}</DrawerTrigger>

      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-4">{children}</DrawerContent>
        {footer && <DrawerFooter>{footer}</DrawerFooter>}
      </DrawerPopup>
    </Drawer>
  );
}
