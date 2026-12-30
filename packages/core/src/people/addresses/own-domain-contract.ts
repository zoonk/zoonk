import { z } from "zod";

const OWN_DOMAIN_STATES = ["failing", "live", "removing", "waiting"] as const;

export const ownDomainSchema = z
  .object({
    domain: z
      .object({
        hostname: z.string().meta({ description: "Such as `ana.com`, without `https://`" }),
        state: z
          .enum(OWN_DOMAIN_STATES)
          .meta({
            description:
              "`waiting` until its DNS records are there, `live` once it opens the page, `failing` when its records went missing, two days before it's taken off, and `removing` while it's being taken off",
          }),
      })
      .nullable()
      .meta({ description: "Null when they have none", id: "OwnDomain" }),
    manageUrl: z
      .string()
      .meta({ description: "Where they connect one or take it off, on the web" }),
  })
  .meta({ id: "OwnDomainState" });

export type OwnDomainState = z.infer<typeof ownDomainSchema>;
