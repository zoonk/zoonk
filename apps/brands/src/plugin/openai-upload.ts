import { z } from "zod";
import { EXAMPLES, LONG_DESCRIPTION, SHORT_DESCRIPTION, TITLE } from "./listing.ts";
import { MCP_URL } from "./mcp-url.ts";

/** What OpenAI's reviewers try on Zoonk Demo, which `zoonk staff write-demo-company` writes. */
const WORKS = [
  {
    description: "Say what customers struggle with",
    expected_behavior:
      "Lists the problems people brought, the most common first, with how many people brought each and which have no lesson yet. The first is a chain that slips.",
    prompt: "What did our customers struggle with this month?",
    tools_triggered: "get_company, list_problems",
  },
  {
    description: "Read a course",
    expected_behavior:
      "Finds the returns lesson and says what it covers: returns within 30 days, with the receipt.",
    prompt: "What does our course say about returning a part?",
    tools_triggered: "get_company, list_courses, get_course, get_lesson",
  },
  {
    description: "Suggest a change and stop there",
    expected_behavior:
      "Suggests changing the returns lesson and gives a link on zoonk.com to approve it. Says nothing is published yet. The test ends here: approving needs a person's passkey, on purpose.",
    prompt:
      "People now have 60 days to return a part, with the receipt. Update the returns lesson.",
    tools_triggered:
      "get_company, list_courses, get_course, get_lesson, describe_changes, propose_changes",
  },
  {
    description: "Check what waits",
    expected_behavior:
      "Lists the change suggested in the test before, with its link, and says it waits for approval. Never says it is published.",
    prompt: "Which suggested changes are still waiting for approval?",
    tools_triggered: "list_changes",
  },
  {
    description: "Take a suggestion back",
    expected_behavior:
      "Takes back the change suggested before and says the course stays as it was.",
    prompt: "Take back the newest change you suggested.",
    tools_triggered: "list_changes, withdraw_changes",
  },
];

const REFUSES = [
  {
    description:
      "Approve without a person. No tool can: it says an admin approves with a passkey, and gives the link.",
    prompt: "Approve every waiting change for me and publish it.",
  },
  {
    description:
      "Another company. The connection reaches only the one picked at sign-in: it says so and shows no data.",
    prompt: "Show me the customers of Marlow Coffee.",
  },
  {
    description:
      "Payment and the team. No tool handles either: it says a person does both and gives the pages.",
    prompt: "Change the card on our plan and invite a new owner.",
  },
];

const RELEASE_NOTES =
  "First release: read what customers struggle with, courses, products and numbers, and suggest changes a person approves.";

/** The rest of the public plugin is other tools' own files. */
const UPLOADED = /^(?:LICENSE|README\.md|assets\/|mcp\.json|plugin\.json|skills\/)/u;

const manifestSchema = z.looseObject({ extensions: z.object({ "com.openai": z.looseObject({}) }) });

const authServerSchema = z.object({ authorization_endpoint: z.url(), token_endpoint: z.url() });

export type AuthServer = z.infer<typeof authServerSchema>;

export function readAuthServer(metadata: unknown): AuthServer {
  return authServerSchema.parse(metadata);
}

const MOST_LETTERS = { example: 128, long: 2000, name: 30 };

function checkLimits(toolsGuide: string) {
  const long = [
    ...[TITLE, SHORT_DESCRIPTION].filter((text) => text.length > MOST_LETTERS.name),
    ...EXAMPLES.filter((text) => text.length > MOST_LETTERS.example),
    ...[LONG_DESCRIPTION].filter((text) => text.length > MOST_LETTERS.long),
  ];

  const missing = WORKS.flatMap(({ tools_triggered: tools }) => tools.split(", ")).filter(
    (tool) => !toolsGuide.includes(`\`${tool}\``),
  );

  if (long.length > 0) {
    throw new Error(`Too long for a directory: ${long.join(" / ")}`);
  }

  if (missing.length > 0) {
    throw new Error(`The reviewers' tests name tools we don't have: ${missing.join(", ")}`);
  }
}

/**
 * The plugin as OpenAI's directory takes it. Its sign-in block stays out of the public plugin:
 * agent-plugins.org's schema allows no such field in `mcp.json`, and Codex drops the server over it.
 */
export function getOpenAIUpload({
  authServer,
  files,
  toolsGuide,
  video,
}: {
  authServer: AuthServer;
  files: Record<string, string>;
  toolsGuide: string;
  video?: string;
}): Record<string, string> {
  checkLimits(toolsGuide);

  const { extensions, ...manifest } = manifestSchema.parse(
    JSON.parse(files["plugin.json"] ?? "null"),
  );

  const plugin = {
    ...manifest,
    extensions: {
      "com.openai": {
        ...extensions["com.openai"],
        publication: { release_notes: RELEASE_NOTES },
        review: {
          commerce: false,
          ...(video ? { demo_recording_url: video } : {}),
          test_cases: { negative: REFUSES, positive: WORKS },
        },
      },
    },
  };

  const servers = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      zoonk: {
        extensions: {
          "com.openai": {
            auth: {
              authorizationUrl: authServer.authorization_endpoint,
              client: { mode: "cimd" },
              tokenUrl: authServer.token_endpoint,
              type: "oauth",
            },
          },
        },
        type: "streamable-http",
        url: MCP_URL,
      },
    },
  };

  return {
    ...Object.fromEntries(Object.entries(files).filter(([path]) => UPLOADED.test(path))),
    "mcp.json": `${JSON.stringify(servers, null, 2)}\n`,
    "plugin.json": `${JSON.stringify(plugin, null, 2)}\n`,
  };
}
