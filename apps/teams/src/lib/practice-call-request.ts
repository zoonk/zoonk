import "server-only";

const NOTHING = 204;
const NOT_FOUND = 404;

const HEADERS = { "Cache-Control": "no-store" };

export function refuseCall(status: number = NOT_FOUND): Response {
  return new Response(null, { headers: HEADERS, status });
}

export function answerNothing(): Response {
  return new Response(null, { headers: HEADERS, status: NOTHING });
}

export function answerCall(body: unknown, status?: number): Response {
  return Response.json(body, { headers: HEADERS, status });
}

/**
 * Its headers go at once, so the page knows our server has the line, and what comes of it follows. JSON may
 * start with a space, and nothing is sent before a first byte.
 */
export function streamCallAnswer(answer: Promise<unknown>): Response {
  const body = new ReadableStream<string>({
    start: async (controller) => {
      controller.enqueue(" ");
      controller.enqueue(JSON.stringify(await answer));
      controller.close();
    },
  });

  return new Response(body.pipeThrough(new TextEncoderStream()), {
    headers: { ...HEADERS, "Content-Type": "application/json" },
  });
}
