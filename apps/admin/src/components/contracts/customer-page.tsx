import {
  AdminDetailBody,
  type AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";

export function CustomerPage({
  children,
  parents,
}: Pick<React.ComponentProps<typeof AdminDetailHeader>, "parents"> & {
  children: React.ReactNode;
}) {
  return (
    <AdminDetailPage
      fallback={
        <>
          <AdminDetailHeaderSkeleton actions="buttons" parents={parents} />
          <AdminDetailBody>
            <AdminSectionSkeleton rows={6} />
            <AdminSectionSkeleton />
          </AdminDetailBody>
        </>
      }
    >
      {children}
    </AdminDetailPage>
  );
}
