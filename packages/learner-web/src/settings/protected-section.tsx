import { getLearnerSession } from "@zoonk/core/users/get-session";
import { AuthGate } from "../components/auth-gate";

export async function ProtectedSection({
  allowGuests = false,
  children,
  next,
}: {
  allowGuests?: boolean;
  children: React.ReactNode;
  next: string;
}) {
  const session = await getLearnerSession();

  if (!session || (session.user.isAnonymous && !allowGuests)) {
    return <AuthGate bar next={next} />;
  }

  return children;
}
