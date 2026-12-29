import { smoothStream } from "ai";

/**
 * With an object as its output, `streamText` parses the whole answer again for every piece of text
 * and keeps each parse until the stream ends. Pieces are about a token long, so a long answer
 * takes the server's thread from every other request.
 */
export const pieceForEachObject = smoothStream({ chunking: /\{/u, delayInMs: null });

/** For an answer nobody reads until it's whole. */
export const wholeAnswerAtOnce = smoothStream({ chunking: () => null, delayInMs: null });
