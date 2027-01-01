import { type TeamsWorld, makeTeamsWorld } from "../teams-world";
import { fillCourses } from "./fill-courses";
import { fillPhotos, pickFaces } from "./fill-looks";
import { fillPeople } from "./fill-people";
import { fillPictures } from "./fill-pictures";
import { fillPractice } from "./fill-practice";
import { fillTopics } from "./fill-topics";

/** Something in every place a read looks, so an answer says all it can to whoever may hear it. */
export async function makeFullWorld(): Promise<TeamsWorld> {
  const world = await makeTeamsWorld({ hasOwnThings: true });
  await fillPeople(world);
  await fillCourses(world);
  await fillPractice(world);
  await fillTopics(world);
  await fillPictures(world);
  await fillPhotos(world);
  await pickFaces(world, ["marcus"]);
  return world;
}
