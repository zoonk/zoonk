"use client";

import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Whose it is, for whoever holds the phone. */
function AlertList({ students }: Pick<Roll, "students">) {
  return (
    <ListGroup>
      {students.map(({ alerts, enrollmentId, name }) => (
        <ListRow key={enrollmentId}>
          <ListRowContent>
            <ListRowTitle>{name.full}</ListRowTitle>
            {alerts.map((alert) => (
              <ListRowDescription className="text-foreground text-sm" key={alert}>
                {alert}
              </ListRowDescription>
            ))}
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/**
 * What everyone with these students must know, over their faces so somebody new to the class meets it first. Whose
 * it is opens in a sheet, since the class may be looking at the same screen.
 */
export function ClassAlerts({ students }: Pick<Roll, "students">) {
  const t = useExtracted();
  const alerted = students.filter(({ alerts }) => alerts.length > 0);

  const title = t({
    description: "Opens what everyone with these students must know, such as an allergy.",
    message: "Health alerts",
  });

  return (
    alerted.length > 0 && (
      <Drawer>
        <DrawerTrigger
          render={
            <ListRowButton>
              <ListRowIcon className="text-warning">
                <CircleAlertIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{alerted.length}</ListRowTrailing>
            </ListRowButton>
          }
        />
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <AlertList students={alerted} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    )
  );
}
