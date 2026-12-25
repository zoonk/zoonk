import { type ContractPayment, type OrganizationContract, type Subscription } from "@zoonk/db";
import { getContractStage } from "./contract-needs";

type StoredContract = OrganizationContract & {
  payments: ContractPayment[];
  subscription: Pick<Subscription, "plan"> | null;
};

export const SHOWN_CONTRACT_FIELDS = {
  with: {
    payments: { orderBy: { dueOn: "asc" as const } },
    subscription: { columns: { plan: true } },
  },
} as const;

export function toShownContract(
  { aiInsideUpTo, payments, price, subscription, ...contract }: StoredContract,
  today: string,
) {
  return {
    ...contract,
    aiInsideUpTo: aiInsideUpTo === null ? null : Number(aiInsideUpTo),
    payments: payments.map(({ amount, ...payment }) => ({
      ...payment,
      amount: amount === null ? null : Number(amount),
    })),
    plan: subscription?.plan ?? null,
    price: price === null ? null : Number(price),
    stage: getContractStage({ ...contract, payments, price }, today),
  };
}

export type ShownContract = ReturnType<typeof toShownContract>;
