"use server";

import { INSPECTOR_COOKIE } from "@/lib/inspector-cookie";
import { openInspectorLink } from "@zoonk/core/teams/proof/inspector";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";

const openSchema = z.object({ name: z.string(), token: z.string() });

/** Somebody with the link says who they are. The link's own end closes the file, whatever this cookie says. */
export async function openInspectorLinkAction(
  sent: Unchecked<{ name: string; token: string }>,
): Promise<{ isOpen: boolean }> {
  const { data } = openSchema.safeParse(sent);
  const visit = data ? await openInspectorLink(data) : null;

  if (!visit) {
    return { isOpen: false };
  }

  const jar = await cookies();

  // Gone when the browser closes, so the next person at a shared computer says their own name.
  jar.set(INSPECTOR_COOKIE, visit.visitId, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });

  refresh();
  return { isOpen: true };
}
