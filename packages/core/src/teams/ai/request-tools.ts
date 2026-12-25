import "server-only";
import { prisma } from "@zoonk/db";
import { TeamsProposalState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineCapability } from "../../brands/capabilities/define-capability";
import { findProposal } from "../proposals/find-proposal";
import { proposalInput } from "../proposals/proposal-contract";
import { getProposalUrl } from "../proposals/proposal-url";
import { proposeToTeam, withdrawProposal } from "../proposals/propose";

const products = ["teams"] as const;

const NOT_THERE = { message: "Nothing of this company has that id.", status: "notFound" } as const;

export const askForTeam = defineCapability({
  command: "ask",
  description:
    "Asks to give a course, a conversation or something to do to whole teams, to add a conversation to practice, or to remind whoever still has something to do, in words you write. With batchId, the lessons propose_changes stored are read on the same page and approved with one passkey, so this approveAt is the only link to give. Nobody gets anything until a person approves at approveAt: always give them that link.",
  effect: "propose",
  input: proposalInput,
  method: "POST",
  name: "ask_for_team",
  output: z.object({
    approveAt: z
      .url()
      .meta({ description: "Give this to the person: it's where they read and approve it" }),
    done: z.literal(false).meta({ description: "Nothing happened yet" }),
    requestId: uuidSchema(),
  }),
  path: "/requests",
  products,
  role: "member",
  run: async (caller, input) => {
    const asked = await proposeToTeam({ caller, input });

    return asked.status === "proposed"
      ? {
          data: {
            approveAt: getProposalUrl({ address: caller.slug, id: asked.proposalId }),
            done: false as const,
            requestId: asked.proposalId,
          },
          status: "ok",
        }
      : asked;
  },
  summary: "Ask to give something to your teams, for a person to approve",
  title: "Ask for the team",
});

const requestIdSchema = uuidSchema().meta({
  description: "The requestId ask_for_team answered, or the batchId of propose_changes",
});

export const getRequest = defineCapability({
  command: "request",
  description:
    "Whether a person approved what was asked, and why not when they said no. Ask when the person says they decided, not in a loop.",
  effect: "read",
  input: z.strictObject({ requestId: requestIdSchema }),
  name: "get_request",
  open: true,
  output: z.object({
    approveAt: z.url().nullable().meta({ description: "null once nothing waits" }),
    state: z
      .enum(TeamsProposalState)
      .meta({
        description:
          "waiting: for a person. approved: being applied. applied: done. declined, withdrawn: nothing happened",
      }),
    why: z.string().nullable().meta({ description: "What the person who said no wrote" }),
  }),
  path: "/requests/{requestId}",
  products,
  role: "member",
  run: async ({ organizationId, slug }, { requestId }) => {
    const found = await findProposal(prisma, { id: requestId, organizationId });

    return found
      ? {
          data: {
            approveAt:
              found.state === "waiting" ? getProposalUrl({ address: slug, id: found.id }) : null,
            state: found.state,
            why: found.why,
          },
          status: "ok",
        }
      : NOT_THERE;
  },
  summary: "Whether something you asked was approved",
  title: "Status of a request",
});

export const withdrawRequest = defineCapability({
  command: "request withdraw",
  description: "Takes back something this person's tools asked that nobody decided yet.",
  destructive: true,
  effect: "propose",
  input: z.strictObject({ requestId: requestIdSchema }),
  method: "POST",
  name: "withdraw_request",
  output: z.object({ withdrawn: z.boolean() }),
  path: "/requests/{requestId}/withdraw",
  products,
  role: "member",
  run: async ({ organizationId, userId }, { requestId }) => {
    const found = await findProposal(prisma, { id: requestId, organizationId });

    return found
      ? {
          data: { withdrawn: await withdrawProposal({ id: found.id, organizationId, userId }) },
          status: "ok",
        }
      : NOT_THERE;
  },
  summary: "Take back a request nobody decided yet",
  title: "Withdraw a request",
});
