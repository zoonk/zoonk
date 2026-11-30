import { createSourceUploadToken } from "@zoonk/core/library/sources/create-upload-token";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createUploadToken } from "./route";

vi.mock("@zoonk/core/library/sources/create-upload-token", () => ({
  createSourceUploadToken: vi.fn(),
}));

const USER_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";
const PATHNAME = `sources/${USER_ID}/edital.pdf`;
const VALID_UNTIL = Date.now() + 15 * 60 * 1000;

function signedToken(pathname = PATHNAME) {
  const scope = { operations: ["put"], pathname, storeId: "private", validUntil: VALID_UNTIL };

  return {
    clientSigningToken: "client-signing-token",
    delegationToken: `${Buffer.from(JSON.stringify(scope)).toString("base64url")}.signature`,
    validUntil: VALID_UNTIL,
  };
}

function tokenRequest(body: unknown) {
  return new NextRequest("http://localhost/v1/uploads/tokens", {
    body: JSON.stringify(body),
    method: "POST",
  });
}

const PRESIGN_EVENT = {
  payload: { clientPayload: null, multipart: false, pathname: PATHNAME },
  type: "blob.generate-presigned-url",
};

describe("POST /v1/uploads/tokens", () => {
  beforeEach(() => {
    vi.mocked(createSourceUploadToken).mockResolvedValue({
      status: "ready",
      token: signedToken(),
      urlOptions: { addRandomSuffix: false, allowOverwrite: false, ttlDays: 1 },
    });
  });

  it("answers Vercel Blob's presign event with a signed upload of the requested file, set to expire", async () => {
    const response = await createUploadToken(tokenRequest(PRESIGN_EVENT));

    expect(response.status).toBe(200);

    await expect(response.json()).resolves.toStrictEqual({
      presignedUrlPayload: {
        delegationToken: signedToken().delegationToken,
        params: {
          "vercel-blob-add-random-suffix": "false",
          "vercel-blob-allow-overwrite": "false",
          "vercel-blob-ttl-days": "1",
        },
        signature: expect.any(String),
      },
      type: "blob.generate-presigned-url",
    });

    expect(createSourceUploadToken).toHaveBeenCalledWith({ pathname: PATHNAME });
  });

  it("signs a file named in any language, since the apps keep its name out of the path", async () => {
    const pathname = getSourceUploadPathname({ fileName: "한국사 프린트.pdf", userId: USER_ID });

    vi.mocked(createSourceUploadToken).mockResolvedValue({
      status: "ready",
      token: signedToken(pathname),
      urlOptions: { addRandomSuffix: false, allowOverwrite: false, ttlDays: 1 },
    });

    const response = await createUploadToken(
      tokenRequest({ ...PRESIGN_EVENT, payload: { ...PRESIGN_EVENT.payload, pathname } }),
    );

    expect(response.status).toBe(200);
  });

  it("rejects the upload-completed callback, since uploads are registered through POST /v1/uploads", async () => {
    const response = await createUploadToken(
      tokenRequest({ payload: { blob: {} }, type: "blob.upload-completed" }),
    );

    expect(response.status).toBe(400);
    expect(createSourceUploadToken).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "unauthorized" as const }, 401, "UNAUTHORIZED"],
    [{ status: "invalidPathname" as const }, 400, "BAD_REQUEST"],
    [
      {
        limit: {
          limit: 3,
          period: "day" as const,
          resource: "upload" as const,
          tier: "free" as const,
        },
        status: "limitReached" as const,
      },
      402,
      "USAGE_LIMIT_REACHED",
    ],
  ])("maps %o to HTTP %i", async (result, status, code) => {
    vi.mocked(createSourceUploadToken).mockResolvedValue(result);

    const response = await createUploadToken(tokenRequest(PRESIGN_EVENT));

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });
});
