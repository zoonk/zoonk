import { createBaseConfig } from "@zoonk/e2e/base.config";

export default createBaseConfig({
  testDir: "./e2e",
  // Its files go to a folder (`blob-store.ts`), which only needs the store to have a name.
  webServerEnv: { PRIVATE_BLOB_STORE_ID: "store_e2e" },
});
