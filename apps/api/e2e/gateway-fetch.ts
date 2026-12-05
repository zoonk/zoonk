// By path: the package name resolves to this file in E2E builds.
import { blockTestGatewayFetch as failGatewayCall } from "../../../packages/ai/src/_utils/block-test-gateway-fetch";
import { holdInsideRuns } from "../src/lib/model-call-hold";

/** @public The API's E2E alias replaces the gateway's test kill switch with this one. */
export const blockTestGatewayFetch = holdInsideRuns(failGatewayCall);
