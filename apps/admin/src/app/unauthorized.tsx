import { AdminGateScreen } from "@/components/admin-gate-screen";
import { LogoutButton } from "@/components/logout";
import { getSession } from "@zoonk/core/users/get-session";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { MAIN_URL } from "@zoonk/utils/url";
import { Suspense } from "react";

async function LoggedInAs() {
  const session = await getSession();

  return session ? (
    <>
      You&apos;re logged in as <span className="block wrap-anywhere">{session.user.email}.</span>
    </>
  ) : null;
}

export default function Unauthorized() {
  return (
    <AdminGateScreen
      action={
        <>
          <a className={QUIET_ACTION_LINK_CLASS} href={MAIN_URL}>
            Go to Zoonk
          </a>
          <LogoutButton />
        </>
      }
      title="This account can't open Admin"
    >
      <Suspense fallback={null}>
        <LoggedInAs />
      </Suspense>
      Admin is for Zoonk staff.
    </AdminGateScreen>
  );
}
