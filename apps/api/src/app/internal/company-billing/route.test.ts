import { answerBilling } from "@zoonk/core/brands/billing/answer-billing";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as askAboutBill } from "./route";

vi.mock("@zoonk/core/brands/billing/answer-billing", () => ({
  answerBilling: vi.fn(async () => ({ isUnsaved: true })),
}));

const ASK = { ask: "hasUnsavedCheckout", organizationId: "019c9bd7-bf11-73cb-9cc8-fe371298190b" };

function send({ body = ASK, secret }: { body?: unknown; secret?: string }) {
  return askAboutBill(
    new Request("http://localhost/internal/company-billing", {
      body: JSON.stringify(body),
      headers: secret ? { [FOLLOW_UP_SECRET_HEADER]: secret } : {},
      method: "POST",
    }),
  );
}

describe("POST /internal/company-billing", () => {
  beforeEach(() => vi.stubEnv("APP_FOLLOW_UP_SECRET", "expected"));

  it("answers only our own apps, about a company and a question it knows", async () => {
    const refused = await Promise.all([
      send({}),
      send({ secret: "wrong" }),
      send({ body: { ...ASK, ask: "refund" }, secret: "expected" }),
      send({ body: { ...ASK, organizationId: "acme" }, secret: "expected" }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([401, 401, 400, 400]);
    expect(answerBilling).not.toHaveBeenCalled();

    const answered = await send({ secret: "expected" });

    await expect(answered.json()).resolves.toStrictEqual({ isUnsaved: true });
    expect(answerBilling).toHaveBeenCalledExactlyOnceWith(ASK);
  });
});
