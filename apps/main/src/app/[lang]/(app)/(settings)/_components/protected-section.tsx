import { AuthGate } from "@/components/auth-gate";
import { getSession } from "@zoonk/core/users/get-session";

export async function ProtectedSection({
  allowGuests = false,
  children,
  next,
}: {
  allowGuests?: boolean;
  children: React.ReactNode;
  next: string;
}) {
  const session = await getSession();

  if (!session || (session.user.isAnonymous && !allowGuests)) {
    return <AuthGate bar next={next} />;
  }

  return children;
}
