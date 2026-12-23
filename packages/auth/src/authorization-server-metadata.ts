import { oauthProviderAuthServerMetadata } from "@better-auth/oauth-provider";
import { auth } from "@zoonk/auth";

export const getAuthorizationServerMetadata = oauthProviderAuthServerMetadata(auth);
