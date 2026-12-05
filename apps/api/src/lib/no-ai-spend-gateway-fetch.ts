// By path: the package name resolves to this file in the API's builds.
import { holdsAiCalls } from "../../../../packages/ai/src/_utils/no-ai-spend";
import { noAiSpendGatewayFetch as failCall } from "../../../../packages/ai/src/_utils/no-ai-spend-gateway-fetch";
import { holdInsideRuns } from "./model-call-hold";

/**
 * @public The API's alias replaces the gateway's no-spend switch with this one. Under
 * `ZOONK_NO_AI_SPEND=hold`, a generation waits on its first model call instead of failing, so a
 * walk can open its wait in the running app.
 */
export const noAiSpendGatewayFetch = holdsAiCalls() ? holdInsideRuns(failCall) : failCall;
