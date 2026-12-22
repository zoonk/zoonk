import { auth } from "@zoonk/auth";
import { toNextJsHandler } from "@zoonk/auth/next";

export const { GET, POST } = toNextJsHandler(auth);
