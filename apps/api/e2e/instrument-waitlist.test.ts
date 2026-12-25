import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";

const baseURL = process.env.E2E_BASE_URL ?? "";

test.describe("Instrument waitlist API", () => {
  test("requires authentication", async () => {
    const api = await request.newContext({ baseURL });

    const responses = await Promise.all([
      api.get("/v1/me/instrument-waitlist"),
      api.post("/v1/me/instrument-waitlist", { data: { instrument: "guitar", language: "en" } }),
      api.delete(`/v1/me/instrument-waitlist/${randomUUID()}`),
    ]);

    expect(responses.map((response) => response.status())).toStrictEqual([401, 401, 401]);

    await api.dispose();
  });
});
