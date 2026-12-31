import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { OwnStudentProvider } from "./own-student";

/** Whoever is in now, so a shared computer shows each student their own. */
export async function WithOwnStudent({ children }: { children: React.ReactNode }) {
  const me = await getMyName();
  return <OwnStudentProvider student={me?.isStudent ? me : null}>{children}</OwnStudentProvider>;
}
