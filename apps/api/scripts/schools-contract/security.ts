import { opensByPhoneLink } from "@zoonk/core/schools/phone/run-phone-link";
import { type PhoneOperation } from "@zoonk/core/schools/phone/run-phone-operation";
import { MESSAGE_LINK_HEADER } from "@zoonk/core/schools/sessions/message-link-header";
import { SCHOOL_SESSION_HEADER } from "@zoonk/core/schools/sessions/school-session-token";
import { type ZodOpenApiComponentsObject } from "zod-openapi";

type Requirement = Record<string, string[]>;

/** An adult's Zoonk account, or the session a child or a family got in with. Never both in one request. */
const ACCOUNT: Requirement = { bearerAuth: [] };
const SCHOOL_SESSION: Requirement = { schoolSession: [] };
const MESSAGE_LINK: Requirement = { messageLink: [] };

export const ANYONE_SIGNED_IN = [ACCOUNT, SCHOOL_SESSION];
export const ANYONE_WITH_A_MESSAGE = [MESSAGE_LINK, ...ANYONE_SIGNED_IN];

export const SECURITY_SCHEMES = {
  bearerAuth: {
    description: "An adult's Zoonk session, in the Authorization header",
    scheme: "bearer",
    type: "http",
  },
  messageLink: {
    description:
      "What a message's address holds after its #. It opens that message alone, whatever else is sent, and the message is the link's: a `deliveryId` beside it is ignored",
    in: "header",
    name: MESSAGE_LINK_HEADER,
    type: "apiKey",
  },
  schoolSession: {
    description: "What a child or a family got when they signed in",
    in: "header",
    name: SCHOOL_SESSION_HEADER,
    type: "apiKey",
  },
} satisfies NonNullable<ZodOpenApiComponentsObject["securitySchemes"]>;

export function getSecurity(operation: PhoneOperation): Requirement[] {
  const byLink = opensByPhoneLink(operation.name) ? [MESSAGE_LINK] : [];

  if (operation.kind === "task") {
    return [...(operation.beforeSignIn ? [{}] : []), ...byLink, ...ANYONE_SIGNED_IN];
  }

  const { audiences } = operation;

  return [
    ...byLink,
    ...(audiences.includes("staff") || audiences.includes("family") ? [ACCOUNT] : []),
    ...(audiences.includes("student") || audiences.includes("family") ? [SCHOOL_SESSION] : []),
  ];
}
