import { DetailsDrawer } from "./details-drawer";
import {
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "./list-group";

/**
 * A row that opens a sheet titled as the row, with how much the sheet holds at the row's end
 * (`trailing`).
 */
export function SheetRow({
  children,
  footer,
  icon,
  title,
  trailing,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  icon: React.ReactNode;
  title: string;
  trailing?: React.ReactNode;
}) {
  return (
    <DetailsDrawer
      footer={footer}
      label={
        <>
          <ListRowLeading>{icon}</ListRowLeading>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            {trailing !== undefined && (
              <ListRowTrailing className="tabular-nums">{trailing}</ListRowTrailing>
            )}
          </ListRowBody>
        </>
      }
      title={title}
      trigger="row"
    >
      {children}
    </DetailsDrawer>
  );
}
