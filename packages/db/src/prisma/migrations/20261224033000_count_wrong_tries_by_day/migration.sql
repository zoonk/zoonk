-- The school's day a key's wrong tries were made. Another day starts the count again, and getting in doesn't.
ALTER TABLE "school_keys" ADD COLUMN "tried_on" DATE;
