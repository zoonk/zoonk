import { auth } from "@zoonk/auth";
import { cacheTag } from "next/cache";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getUserSessionCacheTag } from "../cache/tags";
import { getLearnerSession, getMemberSession, getSession } from "./get-session";

// `setup-tests.ts` replaces it for every other test: this one tests the real one.
vi.unmock("./get-session");

const authMocks = vi.hoisted(() => ({ getSession: vi.fn<(input: unknown) => Promise<unknown>>() }));

vi.mock("@zoonk/auth", () => ({ auth: { api: { getSession: authMocks.getSession } } }));

vi.mock("next/headers", () => ({ headers: vi.fn() }));

describe(getSession, () => {
  beforeEach(() => {
    authMocks.getSession.mockResolvedValue(null);
  });

  it("passes the current request headers to Better Auth", async () => {
    const requestHeaders = new Headers({ authorization: "Bearer token" });
    const session = { user: { id: "user-id" } };
    vi.mocked(headers).mockResolvedValue(requestHeaders);
    authMocks.getSession.mockResolvedValue(session);

    await expect(getSession()).resolves.toBe(session);

    expect(auth.api.getSession).toHaveBeenCalledExactlyOnceWith({
      headers: requestHeaders,
      query: { disableRefresh: false },
    });

    expect(cacheTag).toHaveBeenCalledExactlyOnceWith(getUserSessionCacheTag("user-id"));
  });

  it("leaves renewing a browser's login to the read that can write its cookie", async () => {
    vi.mocked(headers).mockResolvedValue(
      new Headers({ cookie: "better-auth.session_token=token" }),
    );

    await getSession();

    expect(authMocks.getSession).toHaveBeenCalledWith(
      expect.objectContaining({ query: { disableRefresh: true } }),
    );
  });

  it.each(["www.zoonk.com", "api.zoonk.com", "localhost:3000", "branch.main.my-clone.localhost"])(
    "keeps the account on %s without selecting a company",
    async (host) => {
      vi.mocked(headers).mockResolvedValue(new Headers({ host }));
      const account = { session: { id: "login" }, user: { id: "person" } };
      authMocks.getSession.mockResolvedValue(account);

      await expect(getLearnerSession()).resolves.toStrictEqual({ ...account, site: null });
      await expect(getMemberSession()).resolves.toBeNull();
    },
  );

  it.each(["cedar.zoonk.app", "learn.cedar.example", "cedar.localhost:3203"])(
    "never gives %s account access",
    async (host) => {
      vi.mocked(headers).mockResolvedValue(new Headers({ host }));
      authMocks.getSession.mockResolvedValue({ user: { id: "person" } });

      await expect(getSession()).resolves.toBeNull();
    },
  );
});
