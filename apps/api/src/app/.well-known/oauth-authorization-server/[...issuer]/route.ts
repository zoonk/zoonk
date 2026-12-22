import { metadataCorsOptionsRequestHandler } from "mcp-handler";

/** Our sign-in lives under a path, and its metadata's address puts that path last (RFC 8414). */
export { getAuthorizationServerMetadata as GET } from "@zoonk/auth/authorization-server-metadata";

export const OPTIONS = metadataCorsOptionsRequestHandler();
