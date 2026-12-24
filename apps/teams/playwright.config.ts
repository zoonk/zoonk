import { createBaseConfig } from "@zoonk/e2e/base.config";

/** Where CI's build says it lives. A passkey signs the address of the page it's used on, so the server listens there. */
const { NEXT_PUBLIC_APP_DOMAIN: domain } = process.env;

const config = createBaseConfig({
  testDir: "./e2e",
  webServerPort: domain ? Number(new URL(`http://${domain}`).port) : 0,
});

export default config;
