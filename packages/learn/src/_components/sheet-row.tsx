import { DetailsDrawer } from "./details-drawer";
import {
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";

/**
 * A row that opens a sheet titled as the row, with how much the sheet holds at the row's end
 * (`trailing`).
 */
type SheetRowProps = {
  children: React.ReactNode;
  /** A muted line under the title. */
  description?: string;
  footer?: React.ReactNode;
  title: string;
} & (
  | { icon: React.ReactNode; label?: never; trailing?: React.ReactNode }
  | { icon?: never; label: React.ReactNode; trailing?: never }
);

export function SheetRow({
  children,
  description,
  footer,
  icon,
  label,
  title,
  trailing,
}: SheetRowProps) {
  return (
    <DetailsDrawer
      footer={footer}
      label={
        label ?? (
          <>
            <ListRowLeading>{icon}</ListRowLeading>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
                {description && <ListRowDescription>{description}</ListRowDescription>}
              </ListRowContent>
              {trailing !== undefined && trailing !== null && (
                <ListRowTrailing>{trailing}</ListRowTrailing>
              )}
            </ListRowBody>
          </>
        )
      }
      title={title}
      trigger="row"
    >
      {children}
    </DetailsDrawer>
  );
}
