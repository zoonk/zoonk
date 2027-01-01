import { readCompanyLook } from "@zoonk/core/brands/look/read-company-look";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as readLook } from "./route";

vi.mock("@zoonk/core/brands/look/read-company-look", () => ({
  readCompanyLook: vi.fn(async () => ({ status: "unreadable" })),
}));

const ORGANIZATION_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";

function send({
  organizationId = ORGANIZATION_ID,
  secret,
}: {
  organizationId?: string;
  secret?: string;
}) {
  return readLook(
    new Request("http://localhost/internal/company-look", {
      body: JSON.stringify({ organizationId }),
      headers: secret ? { [FOLLOW_UP_SECRET_HEADER]: secret } : {},
      method: "POST",
    }),
  );
}

describe("POST /internal/company-look", () => {
  beforeEach(() => vi.stubEnv("APP_FOLLOW_UP_SECRET", "expected"));

  it("opens a company's website for our own apps alone", async () => {
    const refused = await Promise.all([
      send({}),
      send({ secret: "wrong" }),
      send({ organizationId: "acme", secret: "expected" }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([401, 401, 400]);
    expect(readCompanyLook).not.toHaveBeenCalled();

    const answered = await send({ secret: "expected" });

    await expect(answered.json()).resolves.toStrictEqual({ status: "unreadable" });
    expect(readCompanyLook).toHaveBeenCalledExactlyOnceWith(ORGANIZATION_ID);
  });
});
