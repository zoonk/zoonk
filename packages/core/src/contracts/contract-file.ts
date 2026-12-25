import "server-only";
import { put } from "@vercel/blob";
import { db } from "@zoonk/db";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { isUuid } from "@zoonk/utils/uuid";
import { type UploadedBlob, readUploadedBlob } from "../library/sources/upload-blob";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { CONTRACT_FOLDER } from "./contract-terms";

const MAX_BYTES = 4_000_000;

const EXTENSIONS: Partial<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** A signed contract or an invoice. It's gone in a day unless a contract keeps it. */
export async function storeContractFile(file: File) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const extension = EXTENSIONS[file.type];

  if (!extension || file.size > MAX_BYTES) {
    return { status: extension ? ("tooLarge" as const) : ("wrongKind" as const) };
  }

  const pathname = `${CONTRACT_FOLDER}${crypto.randomUUID()}.${extension}`;

  await put(pathname, Buffer.from(await file.arrayBuffer()), {
    access: "private",
    addRandomSuffix: false,
    contentType: file.type,
    ttlDays: 1,
    ...getPrivateBlobStore(),
  });

  return { fileName: file.name, fileUrl: pathname, status: "stored" as const };
}

export type ContractFile = UploadedBlob & { fileName: string };

/** A contract's signed file, or a payment's invoice, by the row's id. Whoever calls it checked the person. */
export async function readContractFile(id: string): Promise<ContractFile | null> {
  if (!isUuid(id)) {
    return null;
  }

  const select = { columns: { fileName: true, fileUrl: true } } as const;

  const row =
    (await db.query.organizationContracts.findFirst({ ...select, where: { id } })) ??
    (await db.query.contractPayments.findFirst({ ...select, where: { id } }));

  const blob = row?.fileUrl ? await readUploadedBlob(row.fileUrl) : null;
  return blob && { ...blob, fileName: row?.fileName ?? "contract" };
}

/** The same for our team, whose role is read again for each file. */
export async function readContractFileForStaff(id: string): Promise<ContractFile | null> {
  const staff = await getStaffSessionUser();
  return staff.status === "ready" ? readContractFile(id) : null;
}

/** As a download, so a file somebody sent us never runs as a page of ours. */
export function toContractFileResponse({ bytes, contentType, fileName }: ContractFile): Response {
  return new Response(Buffer.from(bytes), {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "content-type": contentType,
      "x-content-type-options": "nosniff",
    },
  });
}
