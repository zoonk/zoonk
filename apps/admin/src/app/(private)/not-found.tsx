import { AdminPage, AdminPageHeader } from "@/components/admin-page";
import { MainActionBar } from "@/components/main-action-bar";

export default function NotFound() {
  return (
    <AdminPage>
      <AdminPageHeader title="Nothing here">
        The link may be wrong, or what it pointed to was deleted.
      </AdminPageHeader>

      <MainActionBar href="/">Go to Home</MainActionBar>
    </AdminPage>
  );
}
