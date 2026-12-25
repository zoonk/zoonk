import { AdminSection } from "@/components/admin-section";
import { type AdminPublicSource } from "@/data/sources/get-source";
import { listChangeNotices } from "@/data/sources/list-change-notices";
import { ChangeNoticeTable } from "../change-notice-table";

export async function SourceChangeNotices({ source }: { source: AdminPublicSource }) {
  const notices = await listChangeNotices({ id: source.id, owner: "source" });

  return (
    <AdminSection title="What changed">
      <ChangeNoticeTable emptyLabel="No check has found a change yet." notices={notices} showExam />
    </AdminSection>
  );
}
