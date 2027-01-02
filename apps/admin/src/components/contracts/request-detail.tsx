import { AdminDetailBody, AdminDetailColumns, AdminDetailHeader } from "@/components/admin-detail";
import { type Contract } from "@zoonk/core/contracts/contract";
import { toFacts } from "./contract-contact";
import { ContractContact } from "./contract-facts";

export function getRequestName({ askedFor, contactName }: Contract): string {
  return askedFor?.split("\n")[0] ?? contactName ?? "Someone";
}

/** Somebody who asked to talk before they were a customer. */
export function RequestDetail({
  children,
  request,
  ...header
}: Pick<React.ComponentProps<typeof AdminDetailHeader>, "actions" | "menu" | "parents"> & {
  /** What they asked. */
  children: React.ReactNode;
  request: Contract;
}) {
  return (
    <>
      <AdminDetailHeader
        {...header}
        facts={["Asked to talk", "Not here yet"]}
        title={getRequestName(request)}
      />
      <AdminDetailBody>
        <AdminDetailColumns
          aside={<ContractContact contractId={request.id} facts={toFacts(request)} />}
        >
          {children}
        </AdminDetailColumns>
      </AdminDetailBody>
    </>
  );
}
