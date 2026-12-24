import { AdminPage, AdminPageBody, AdminPageHeader } from "@/components/admin-page";
import { Link } from "@/components/link";
import { Button } from "@zoonk/ui/components/button";

export default function NotFound() {
  return (
    <AdminPage>
      <AdminPageHeader title="Nothing here">
        The link may be wrong, or what it pointed to was deleted.
      </AdminPageHeader>

      <AdminPageBody>
        <Button className="w-max" nativeButton={false} render={<Link href="/" />}>
          Go to Home
        </Button>
      </AdminPageBody>
    </AdminPage>
  );
}
