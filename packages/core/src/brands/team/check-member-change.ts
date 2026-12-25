import { type TransactionClient, db } from "@zoonk/db";
import { getPersonName } from "../_utils/person-name";
import { type BrandActionRefusal } from "../approvals/define-brand-action";
import { readBrandRole } from "./roles";

/** The member a change names, unless it isn't this company's or the change would leave no owner. */
export async function checkMemberChange({
  db: client = db,
  memberId,
  organizationId,
}: {
  db?: TransactionClient;
  memberId: string;
  organizationId: string;
}) {
  const [member, owners] = await Promise.all([
    client.query.members.findFirst({
      where: { id: memberId, organizationId },
      with: { user: { columns: { email: true, name: true } } },
    }),
    client.query.members.findMany({
      columns: { id: true },
      where: { organizationId, role: "owner" },
    }),
  ]);

  const role = member && readBrandRole(member.role);

  if (!role) {
    return { problem: "gone", status: "refused" } satisfies BrandActionRefusal;
  }

  return owners.length === 1 && owners[0]?.id === memberId
    ? ({ problem: "lastOwner", status: "refused" } satisfies BrandActionRefusal)
    : {
        ...member.user,
        name: getPersonName(member.user),
        role,
        status: "ready" as const,
        userId: member.userId,
      };
}
