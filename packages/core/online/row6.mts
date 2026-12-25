import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { type Page } from "@playwright/test";
import { LAPTOP, type World, assert, fact, headersFor, hide, look, note, openPerson, step } from "./base.mts";
import { makeCompany, openMember, passNotice, writeCourse } from "./company.mts";
import { database, signInOnScreen } from "./sign-in.mts";

const PORT = 41_733;
/** What Claude Code tells every server about itself. */
const CLAUDE_CODE = "https://claude.ai/oauth/claude-code-client-metadata";
const BACK = `http://localhost:${PORT}/callback`;

/** As a person opens it: signed out there, "Continue" goes through our login and back; the notice comes once. */
async function openLink(world: World, page: Page, link: string, email: string) {
  await page.goto(link);
  const go = page.getByRole("link", { name: "Continue" }), seen = page.getByRole("button", { name: "Got it" });
  await page.waitForTimeout(2500);
  if (await go.count()) { await look(page, "6-link-signed-out"); await go.click();
    // Whoever is already signed in at our API comes straight back.
    await page.waitForFunction(() => location.pathname.includes("/approve/") ? !document.body.innerText.includes("Log in to continue") : document.querySelector("input[type=email], input[name=email]") !== null, null, { timeout: 25_000 });
    if (!page.url().includes("/approve/")) await signInOnScreen(world, page, { email, name: "Paula Nunes" }, "", (url) => url.pathname.includes("/approve/"));
    await page.waitForTimeout(3000);
  }
  if (await seen.count()) { await look(page, "6-link-notice"); await seen.click(); await page.waitForTimeout(3500); }
}

export async function row6(world: World, withs: Record<string, string> = {}) {
  const { db, eq, make, matching, tables } = await database();
  const company = await makeCompany();
  const { address, organizationId } = company;
  const owner = company.people.owner!, worker = company.people.worker!;
  const trainingId = await writeCourse(organizationId);
  const group = await make("teamsGroups", { name: "Support", organizationId });
  await make("teamsGroupPeople", { groupId: group.id, joinedOn: new Date(Date.now() - 20 * 86_400_000), organizationId, personId: worker.id });
  await db.update(tables.teamsCompanies).set({ aiProposes: true }).where(eq(tables.teamsCompanies.organizationId, organizationId));
  const ask = (url: string, init: RequestInit = {}) => fetch(url, { redirect: "manual", ...init, headers: { ...headersFor(world, url), ...(init.headers as Record<string, string>) } });
  let sendAgain: () => Promise<number> = async () => 0;
  let token = "", resourceAt = "", authorize = "", tokenAt = "", clientId = CLAUDE_CODE;

  if (!(await step("6", "An AI finds out how to sign in", async () => {
    const refused = await ask(`${world.api.base}/mcp`, { body: "{}", headers: { "content-type": "application/json" }, method: "POST" });
    const where = /resource_metadata="([^"]+)"/u.exec(refused.headers.get("www-authenticate") ?? "")?.[1];
    note("401", refused.status, refused.headers.get("www-authenticate"));
    assert.equal(refused.status, 401); assert.ok(where);
    if (new URL(where).origin !== world.api.base) fact("6", `NOTE\tthe address it is sent to is ${new URL(where).host === world.api.dep.url ? "the deployment’s own, not the one it asked" : new URL(where).host}`);
    const resource = await (await ask(where)).json() as any;
    note("RESOURCE", resource);
    resourceAt = resource.resource;
    const issuer = new URL(resource.authorization_servers[0]);
    const server = await (await ask(`${issuer.origin}/.well-known/oauth-authorization-server${issuer.pathname}`)).json() as any;
    note("SERVER", server);
    authorize = server.authorization_endpoint; tokenAt = server.token_endpoint;
    if (server.registration_endpoint) {
      const made = await ask(server.registration_endpoint.replace(new URL(server.registration_endpoint).origin, world.api.base), { body: JSON.stringify({ client_name: "Test AI", grant_types: ["authorization_code", "refresh_token"], redirect_uris: [BACK], response_types: ["code"], token_endpoint_auth_method: "none" }), headers: { "content-type": "application/json" }, method: "POST" });
      note("REGISTER", made.status, (await made.text()).slice(0, 400));
    }
    return `${server.registration_endpoint ? "registration offered" : "no registration by request"}, client documents ${server.client_id_metadata_document_supported ? "accepted" : "not named"}, PKCE ${server.code_challenge_methods_supported}`;
  }))) return;

  const person = await openPerson(world, "owner", LAPTOP);
  const { page } = person;
  if (!(await step("6", "Its person signs in, picks the company and says yes", async () => {
    const verifier = randomBytes(32).toString("base64url"), state = randomUUID();
    let arrive: (url: URL) => void = () => null;
    const arrived = new Promise<URL>((resolve) => { arrive = resolve; });
    const server = createServer((request, response) => { const url = new URL(request.url!, BACK); if (url.pathname === "/callback") arrive(url); response.end("Back in your tool"); }).listen(PORT);
    const url = new URL(authorize);
    url.search = new URLSearchParams({ client_id: clientId, code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", redirect_uri: BACK, resource: resourceAt, response_type: "code", scope: "brand:read brand:propose offline_access", state }).toString();
    await page.goto(url.href);
    await look(page, "6-connect-signed-out");
    const connects = (at: URL) => at.pathname.startsWith("/auth/connect");
    const email = page.getByRole("textbox", { name: "Email" }), go = page.getByRole("link", { name: /log in|continue/iu }).or(page.getByRole("button", { name: /log in/iu })).first();
    await email.or(go).first().waitFor();
    if (!(await email.count())) await go.click();
    await signInOnScreen(world, page, { email: owner.email, name: "Paula Nunes" }, "6", connects);
    await page.getByRole("button", { exact: true, name: "Connect" }).waitFor({ timeout: 20_000 });
    await look(page, "6-connect");
    await page.getByRole("button", { exact: true, name: "Connect" }).click();
    const back = await Promise.race([arrived, page.waitForTimeout(25_000).then(() => { throw new Error("It never came back to the tool"); })]);
    server.close();
    assert.equal(back.searchParams.get("state"), state);
    const code = back.searchParams.get("code"); if (!code) throw new Error(`Refused: ${back.searchParams.get("error")} ${back.searchParams.get("error_description")}`);
    hide(code);
    const given = await ask(tokenAt, { body: new URLSearchParams({ client_id: clientId, code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: BACK, resource: resourceAt }), headers: { "content-type": "application/x-www-form-urlencoded" }, method: "POST" });
    const answer = (await given.json()) as any;
    if (!answer.access_token) throw new Error(`No token: ${given.status} ${JSON.stringify(answer).slice(0, 200)}`);
    token = answer.access_token; hide(token); if (answer.refresh_token) hide(answer.refresh_token);
    sendAgain = async () => {
      const twice = await ask(tokenAt, { body: new URLSearchParams({ client_id: clientId, code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: BACK }), headers: { "content-type": "application/x-www-form-urlencoded" }, method: "POST" });
      return twice.status;
    };
    return `a token for ${answer.expires_in} s, scopes ${answer.scope}`;
  }, page))) return;

  let count = 0;
  const call = async (method: string, params: object) => {
    const response = await ask(resourceAt, { body: JSON.stringify({ id: (count += 1), jsonrpc: "2.0", method, params }), headers: { accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, "content-type": "application/json", "mcp-protocol-version": "2025-06-18" }, method: "POST" });
    const text = await response.text();
    const json = JSON.parse(text.startsWith("{") ? text : (/^data: (\{.*\})$/mu.exec(text)?.[1] ?? "{}"));
    note("MCP", method, JSON.stringify(params).slice(0, 200), response.status, JSON.stringify(json).slice(0, 1800));
    return json;
  };
  const tool = async (name: string, args: object = {}) => { const { result } = await call("tools/call", { arguments: args, name }); if (!result || result.isError) throw new Error(`${name}: ${JSON.stringify(result ?? "no answer").slice(0, 300)}`); return result.structuredContent ?? JSON.parse(result.content.at(-1).text); };

  let approveAt = "", requestId = "";
  await step("6", "It reads the company and asks to give a course to a team", async () => {
    await call("initialize", { capabilities: {}, clientInfo: { name: "test", version: "1" }, protocolVersion: "2025-06-18" });
    const { result } = await call("tools/list", {});
    // Without the list no AI finds the tools; the rest is still tried, by their names.
    if (!result) { const listed = await call("tools/list", {}); fact("6", `FAILS\tthe list of its tools, so no AI finds any: ${JSON.stringify(listed.error ?? listed).slice(0, 160)}`); }
    const names = result ? result.tools.map((one: any) => one.name) : [];
    const workplace = await tool("get_workplace");
    const trainings = await tool("list_trainings");
    const training = await tool("get_training", { trainingId }), results = await tool("get_results"), bill = await tool("get_team_bill").catch((error: unknown) => String(error));
    const everything = JSON.stringify([workplace, trainings, training, results, bill]);
    for (const name of ["Paula", "Noah", owner.email, worker.email]) if (everything.includes(name)) throw new Error(`An AI was told a person’s name or address`);
    ({ approveAt, requestId } = await tool("ask_for_team", { give: { by: { days: 7, kind: "daysIn" }, to: { groupIds: [group.id], kind: "teams" }, what: { kind: "training", trainingId } }, reason: "Two people hurt their back this month.", requestKey: randomUUID() }));
    if (await db.$count(tables.teamsWorks, matching.teamsWorks({ organizationId }))) throw new Error("Somebody got it before anybody said yes");
    return `${names.length} tools (${names.join(", ")}); no person’s name in what it reads; the link is ${new URL(approveAt).origin === world.teams.base ? "on the right address" : `on ${new URL(approveAt).host}`}`;
  });
  await step("6", "Words the database refuses, sent by an AI", async () => {
    const say = "Zulmira Quental says my left knee hurts\u0000";
    const { error, result } = await call("tools/call", { arguments: { message: { about: { id: trainingId, kind: "training" }, to: { groupIds: [group.id], kind: "teams" }, words: say }, reason: say, requestKey: randomUUID() }, name: "ask_for_team" });
    return `it answers “${String(error?.message ?? result?.content?.[0]?.text).slice(0, 140)}”; row “refused” and “logs” look for the words`;
  });
  if (withs.only === "tools" || !approveAt) return;
  await step("6", "The link it hands back opens what it asked for", async () => {
    // The browser they connected from: signed in at our API, and not yet on Teams' own address.
    const member = { context: person.context, page };
    await openLink(world, page, approveAt, owner.email);
    await member.page.waitForTimeout(4000);
    await look(member.page, "6-approve-first-sight");
    await member.page.getByRole("heading", { name: "Safe lifting" }).first().waitFor();
    await member.page.getByText("Two people hurt their back this month.").waitFor();
    await look(member.page, "6-approve-no-passkey");
    const learner = await openMember(world, company, "worker");
    await passNotice(learner.page, address);
    await learner.page.goto(approveAt);
    await learner.page.waitForTimeout(1500);
    await look(learner.page, "6-approve-as-learner");
    const sees = await learner.page.getByText("hurt their back").count();
    const stranger = await openPerson(world, "stranger");
    await stranger.page.goto(approveAt);
    await stranger.page.waitForTimeout(1500);
    await look(stranger.page, "6-approve-signed-out");
    const signedOut = await stranger.page.getByText("hurt their back").count();
    if (sees || signedOut) throw new Error(`Seen by somebody it isn’t for: a learner ${sees}, signed out ${signedOut}`);
    return "the owner sees it, a learner and somebody signed out don’t";
  }, page);

  await step("6", "The owner approves with a passkey, and the team has it", async () => {
    // A passkey lives on one address. Previews share none, so this is tried where Teams itself says it lives.
    const at = `https://${world.teams.dep.url}${new URL(approveAt).pathname}`;
    const member = { context: person.context, page };
    await openLink(world, page, at, owner.email);
    const { passkeyFixture } = await import("../../auth/src/passkeys/_test-utils/passkey-authenticator");
    const key = await passkeyFixture(owner.userId);
    const client = await member.context.newCDPSession(member.page);
    await client.send("WebAuthn.enable");
    const { authenticatorId } = await client.send("WebAuthn.addVirtualAuthenticator", { options: { automaticPresenceSimulation: true, hasUserVerification: true, isUserVerified: true, protocol: "ctap2", transport: "internal" } });
    await client.send("WebAuthn.addCredential", { authenticatorId, credential: { credentialId: Buffer.from(key.id, "base64url").toString("base64"), isResidentCredential: false, privateKey: key.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), rpId: world.teams.dep.url, signCount: 1 } });
    await page.goto(at);
    await member.page.waitForTimeout(4000);
    await look(member.page, "6-approve-with-passkey");
    await member.page.getByRole("button", { name: "Approve" }).click();
    await member.page.waitForTimeout(5000);
    await look(member.page, "6-approved");
    let works = 0;
    for (let n = 0; n < 12 && works === 0; n += 1) { works = await db.$count(tables.teamsWorks, matching.teamsWorks({ organizationId })); if (!works) await page.waitForTimeout(3000); }
    note("GIVEN", await db.query.teamsAssignments.findMany({ where: { organizationId } }));
    const { state } = await tool("get_request", { requestId });
    if (!works) throw new Error(`Nobody has it; the request says ${state}`);
    return `${works} person has it, and the AI reads “${state}”`;
  });
  await step("6", "Somebody who stole the sign-in code gets nothing with it, and what it opened is closed", async () => {
    const status = await sendAgain();
    const after = await ask(resourceAt, { body: JSON.stringify({ id: 99, jsonrpc: "2.0", method: "tools/list", params: {} }), headers: { accept: "application/json, text/event-stream", authorization: `Bearer ${token}`, "content-type": "application/json" }, method: "POST" });
    if (status < 400 || after.status !== 401) throw new Error(`the code again answers ${status}, the token after it ${after.status}`);
    return `the code again answers ${status}, and the token from before answers ${after.status}`;
  });
}
