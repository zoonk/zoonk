import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient } from "better-auth/client";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { signWithPasskey } from "./passkey-browser";

const client = createAuthClient({ basePath: BETTER_AUTH_BASE_PATH, plugins: [passkeyClient()] });

export const prompts = { register: () => client.passkey.addPasskey(), sign: signWithPasskey };
