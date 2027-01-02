import { safeAsync } from "@zoonk/utils/error";

/** What this phone keeps for a room with no signal: two days at most. */
const DATABASE = "zoonk-schools";
const KEPT = "kept";
const KEYS = "keys";
const KEY_ID = "own";
const KEEP_MS = 172_800_000;
const IV_BYTES = 12;

type Sealed = {
  data: ArrayBuffer;
  /** Whether the school doesn't have it yet. The rest is only here to read. */
  isUnsent: boolean;
  iv: Uint8Array<ArrayBuffer>;
  until: number;
};

function settle<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error ?? new Error("No storage")));
  });
}

/** What's written is on the device only then: a page that closes before takes back even a write that said yes. */
function commit({ transaction }: IDBObjectStore): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());

    transaction.addEventListener("abort", () =>
      reject(transaction.error ?? new Error("No storage")),
    );
  });
}

let opening: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  opening ??= (async () => {
    const request = indexedDB.open(DATABASE, 1);

    request.addEventListener("upgradeneeded", () => {
      request.result.createObjectStore(KEPT);
      request.result.createObjectStore(KEYS);
    });

    const database = await settle(request);

    // Another tab signing out may delete it, which waits for every tab to let go.
    database.addEventListener("versionchange", () => {
      database.close();
      opening = null;
    });

    return database;
  })();

  return opening;
}

async function openStore(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const database = await openDatabase();
  return database.transaction(name, mode).objectStore(name);
}

/** It never leaves the browser, not even for our own code: `extractable` is false. */
async function getKey(): Promise<CryptoKey> {
  const keys = await openStore(KEYS, "readonly");
  const saved: unknown = await settle(keys.get(KEY_ID));

  if (saved instanceof CryptoKey) {
    return saved;
  }

  const made = await crypto.subtle.generateKey({ length: 256, name: "AES-GCM" }, false, [
    "decrypt",
    "encrypt",
  ]);

  // Another tab may have made one meanwhile, and what it sealed needs that one.
  const writing = await openStore(KEYS, "readwrite");
  const first: unknown = await settle(writing.get(KEY_ID));

  if (first instanceof CryptoKey) {
    return first;
  }

  await settle(writing.put(made, KEY_ID));
  return made;
}

function isSealed(value: unknown): value is Sealed {
  return typeof value === "object" && value !== null && "data" in value && "until" in value;
}

async function unseal({ data, iv }: Sealed): Promise<unknown> {
  const plain = await crypto.subtle.decrypt({ iv, name: "AES-GCM" }, await getKey(), data);
  const value: unknown = JSON.parse(new TextDecoder().decode(plain));
  return value;
}

let writing: Promise<unknown> = Promise.resolve();

/** Sealing takes a moment, and never the same one: each write waits for those before it, so the last thing said stays. */
function inTurn(change: () => Promise<void>): Promise<void> {
  const turn = writing.then(change);
  writing = safeAsync(() => turn);
  return turn;
}

/** Once all that was said so far is on this device. */
export function whenKept(): Promise<unknown> {
  return writing;
}

type ToKeep = Partial<Pick<Sealed, "isUnsent">> & { name: string; value: unknown };

async function write({ isUnsent = false, name, value }: ToKeep): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));

  const data = await crypto.subtle.encrypt(
    { iv, name: "AES-GCM" },
    await getKey(),
    new TextEncoder().encode(JSON.stringify(value)),
  );

  const store = await openStore(KEPT, "readwrite");
  const until = Date.now() + KEEP_MS;
  store.put({ data, isUnsent, iv, until } satisfies Sealed, name);
  await commit(store);
}

export function keep(kept: ToKeep): Promise<void> {
  return inTurn(() => write(kept));
}

export function forget(name: string): Promise<void> {
  return inTurn(async () => {
    const store = await openStore(KEPT, "readwrite");
    await settle(store.delete(name));
  });
}

/** Everything still inside its two days whose name starts with `prefix`, oldest first. */
export async function readKept(prefix: string): Promise<{ name: string; value: unknown }[]> {
  const store = await openStore(KEPT, "readonly");
  const range = IDBKeyRange.bound(prefix, `${prefix}\uFFFF`);

  const [names, rows] = await Promise.all([
    settle(store.getAllKeys(range)),
    settle<unknown[]>(store.getAll(range)),
  ]);

  const kept = names.flatMap((name, index) => {
    const row = rows[index];
    return typeof name === "string" && isSealed(row) ? [{ name, row }] : [];
  });

  const [old, live] = [
    kept.filter(({ row }) => row.until <= Date.now()),
    kept.filter(({ row }) => row.until > Date.now()),
  ];

  await Promise.all(old.map(({ name }) => forget(name)));

  return Promise.all(
    live
      .toSorted((a, b) => a.row.until - b.row.until)
      .map(async ({ name, row }) => ({ name, value: await unseal(row) })),
  );
}

/**
 * For signing out. What's only here to read goes, and what the school doesn't have yet stays, sealed, for whoever did
 * it. With nothing left the whole database goes, the key included.
 */
export function forgetRead(): Promise<void> {
  return inTurn(forgetWhatWasRead);
}

async function forgetWhatWasRead(): Promise<void> {
  const store = await openStore(KEPT, "readwrite");

  const [names, rows] = await Promise.all([
    settle(store.getAllKeys()),
    settle<unknown[]>(store.getAll()),
  ]);

  const read = names.filter((_, index) => {
    const row = rows[index];
    return !isSealed(row) || !row.isUnsent || row.until <= Date.now();
  });

  await Promise.all(read.map((name) => settle(store.delete(name))));

  if (read.length === names.length) {
    store.transaction.db.close();
    opening = null;
    await settle(indexedDB.deleteDatabase(DATABASE));
  }
}
