import { AdminGallerySkeleton } from "@/components/admin-gallery";
import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { type Metadata } from "next";
import { Suspense } from "react";
import { MindMapList } from "./mind-map-list";

export const metadata: Metadata = { title: "Mind maps" };

export default function MindMapsPage({ searchParams }: PageProps<"/mind-maps">) {
  return (
    <AdminPage>
      <AdminPageHeader title="Mind maps" />

      <AdminPageBody>
        <Suspense fallback={<AdminGallerySkeleton mark shape="square" />}>
          <MindMapList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
