import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeTeams } from "../access/run-teams-capability";
import { changeLogo, sendLogo } from "./change-logo";
import { getMyCompanies } from "./my-companies";

// copied-on-purpose: Vitest reads `vi.mock` only where a test file writes it.
vi.mock(import("../../images/upload-image"), () => ({
  uploadImage: ({ fileName }: { fileName: string }) =>
    Promise.resolve({ data: `https://pictures.example/${fileName}`, error: null }),
}));

function square(edge: number) {
  return sharp({ create: { background: "#1f6f54", channels: 3, height: edge, width: edge } })
    .png()
    .toBuffer();
}

function readLogo({ address, as }: TeamsWorld) {
  return as("nina", async () => {
    const mine = await getMyCompanies();
    return mine?.companies.find((company) => company.address === address)?.logo;
  });
}

describe("a company's logo", () => {
  it("shows for everybody there once whoever runs it sends one, and comes off", async () => {
    const world = await makeTeamsWorld();
    const { address: company, organizationId } = world;
    const image = await square(200);

    await expect(world.as("leo", () => sendLogo({ company, image }))).resolves.toStrictEqual({
      status: "forbidden",
    });

    await expect(world.as("maya", () => sendLogo({ company, image }))).resolves.toStrictEqual({
      data: { saved: true },
      status: "ready",
    });

    await expect(readLogo(world)).resolves.toBe(
      `https://pictures.example/teams/${organizationId}/logo.webp`,
    );

    await world.as("maya", () => sendLogo({ company, image: null }));

    await expect(readLogo(world)).resolves.toBeNull();
  });

  it("is never a picture that would blur, one nobody can open or another address", async () => {
    const world = await makeTeamsWorld();
    const { address: company } = world;
    const small = await square(40);

    const answers = await world.as("maya", () =>
      Promise.all([
        sendLogo({ company, image: small }),
        sendLogo({ company, image: Buffer.from("not a picture") }),
        changeTeams(changeLogo, { company, input: { logo: "https://pictures.example/other.png" } }),
      ]),
    );

    expect(answers).toStrictEqual([
      { reason: "tooSmall", status: "refused" },
      { reason: "unreadable", status: "refused" },
      { status: "notFound" },
    ]);
  });
});
