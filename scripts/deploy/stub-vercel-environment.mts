import { vi } from "vitest";

export function stubVercelEnvironment() {
  vi.stubEnv("VERCEL_TOKEN", "test-vercel-token");
  vi.stubEnv("VERCEL_ORG_ID", "test-team");
  vi.stubEnv("VERCEL_PROJECT_ID_API", "api-project");
  vi.stubEnv("VERCEL_PROJECT_ID_SITES", "sites-project");
  vi.stubEnv("VERCEL_PROJECT_ID_SCHOOLS", "schools-project");
  vi.stubEnv("VERCEL_PROJECT_ID_TEAMS", "teams-project");
  vi.stubEnv("VERCEL_PROJECT_ID_MAIN", "main-project");
  vi.stubEnv("VERCEL_PROJECT_ID_ADMIN", "admin-project");
  vi.stubEnv("VERCEL_PROJECT_ID_BRANDS", "brands-project");
  vi.stubEnv("VERCEL_PROJECT_ID_PEOPLE", "people-project");
}
