import { AsyncLocalStorage } from "node:async_hooks";
import { db, eq, tables } from "@zoonk/db";
import { after } from "next/server";
import { vi } from "vitest";
import { leaveTeams } from "../people/leave-with-account";
import { type OwnerCase } from "./owner-cases";

export const hasAccount = async (userId: string) =>
  (await db.query.users.findFirst({ where: { banned: false, id: userId } })) !== undefined;

/** What each request left for after its response. */
const waiting = new AsyncLocalStorage<(() => unknown)[]>();

/** As Better Auth does it: our own write, then the account, and what waited runs whether or not that worked. */
export async function deleteAccount(
  userId: string,
  deletion: OwnerCase["deletion"] = "works",
): Promise<void> {
  const tasks: (() => unknown)[] = [];

  vi.mocked(after).mockImplementation((task) => {
    waiting.getStore()?.push(() => (typeof task === "function" ? task() : task));
  });

  await waiting.run(tasks, () => db.transaction((tx) => leaveTeams(tx, userId)));

  if (deletion !== "fails") {
    await db.delete(tables.users).where(eq(tables.users.id, userId));
  }

  if (deletion !== "loses what comes after it") {
    await Promise.all(tasks.map((task) => task()));
  }
}
