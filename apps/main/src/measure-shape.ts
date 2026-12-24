import { readFileSync } from "node:fs";
import { ServerResponse } from "node:http";
import { Socket } from "node:net";

const SHAPE_FILE = "/tmp/measure-shape.json";
const POSTGRES_PORT = 5432;

/** `db`: ms added to each database round trip. `hold`: ms the streamed part starts late, as on a cold start. */
function readShape(): { db: number; hold: number } {
  try {
    return JSON.parse(readFileSync(SHAPE_FILE, "utf8"));
  } catch {
    return { db: 0, hold: 0 };
  }
}

export function shapeServer() {
  let shape = readShape();

  const socketWrite = Socket.prototype.write;

  Socket.prototype.write = function write(this: Socket, ...args: never[]) {
    if (shape.db === 0 || this.remotePort !== POSTGRES_PORT) {
      return Reflect.apply(socketWrite, this, args);
    }

    setTimeout(() => Reflect.apply(socketWrite, this, args), shape.db);
    return true;
  } as typeof socketWrite;

  const { end, write } = ServerResponse.prototype;
  const held = new WeakMap<ServerResponse, number>();

  function isHeldPage(response: ServerResponse) {
    return (
      response.req?.headers["sec-fetch-dest"] === "document" &&
      String(response.getHeader("content-type")).startsWith("text/html")
    );
  }

  ServerResponse.prototype.write = function heldWrite(this: ServerResponse, ...args: never[]) {
    if (!isHeldPage(this)) {
      return Reflect.apply(write, this, args);
    }

    const writes = held.get(this) ?? 0;
    held.set(this, writes + 1);

    if (writes === 0) {
      shape = readShape();
      return Reflect.apply(write, this, args);
    }

    const hold = shape.hold;

    if (hold === 0) {
      return Reflect.apply(write, this, args);
    }

    setTimeout(() => Reflect.apply(write, this, args), hold);
    return true;
  } as typeof write;

  ServerResponse.prototype.end = function heldEnd(this: ServerResponse, ...args: never[]) {
    if (!isHeldPage(this) || shape.hold === 0) {
      return Reflect.apply(end, this, args);
    }

    setTimeout(() => Reflect.apply(end, this, args), shape.hold);
    return this;
  } as typeof end;
}
