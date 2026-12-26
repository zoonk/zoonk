/**
 * How a phone app sends a message's link, which is a key to that one message: never in an address, a log or an
 * error. A request that carries it is its holder and nobody else, whatever session came with it.
 */
export const MESSAGE_LINK_HEADER = "x-zoonk-message-link";
