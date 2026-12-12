import { errors } from "@/lib/api-errors";

/** A path no operation answers gets the API's error body, so a client reads it like any other 404. */
function unknownOperation() {
  return errors.notFound("No operation at this path");
}

export {
  unknownOperation as DELETE,
  unknownOperation as GET,
  unknownOperation as PATCH,
  unknownOperation as POST,
  unknownOperation as PUT,
};
