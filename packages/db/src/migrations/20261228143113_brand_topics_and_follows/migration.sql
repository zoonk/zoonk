CREATE TABLE "brand_topic_words" (
	"language" varchar(10),
	"name" text NOT NULL,
	"topic_id" uuid,
	CONSTRAINT "brand_topic_words_pkey" PRIMARY KEY("topic_id","language")
);
CREATE TABLE "brand_topics" (
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
CREATE TABLE "follows" (
	"followed_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid,
	"person_id" uuid,
	"product_id" uuid,
	"seen_at" timestamp(3),
	"user_id" uuid NOT NULL,
	CONSTRAINT "follows_user_id_target_key" UNIQUE NULLS NOT DISTINCT("user_id","organization_id","product_id","person_id"),
	CONSTRAINT "follows_one_target" CHECK ((num_nonnulls(organization_id, product_id, person_id) = 1))
);
CREATE TABLE "product_use_words" (
	"language" varchar(10),
	"line" text,
	"title" text NOT NULL,
	"use_id" uuid,
	CONSTRAINT "product_use_words_pkey" PRIMARY KEY("use_id","language")
);
CREATE TABLE "product_uses" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"position" smallint NOT NULL,
	"product_id" uuid NOT NULL,
	"topic_id" uuid
);
CREATE TABLE "product_words" (
	"about" text,
	"edited_at" timestamp(3),
	"language" varchar(10),
	"line" text NOT NULL,
	"product_id" uuid,
	CONSTRAINT "product_words_pkey" PRIMARY KEY("product_id","language")
);
ALTER TABLE "academy_courses" DROP CONSTRAINT "academy_courses_shelf_id_fkey";
DROP INDEX "academy_courses_shelf_id_position_idx";
ALTER TABLE "organizations" ADD COLUMN "links" text[];
ALTER TABLE "courses" ADD COLUMN "brand_topic_id" uuid;
ALTER TABLE "products" ADD COLUMN "position" smallint;
CREATE INDEX "brand_topics_organization_id_position_idx" ON "brand_topics" ("organization_id","position");
CREATE INDEX "courses_brand_topic_id_idx" ON "courses" ("brand_topic_id");
CREATE INDEX "follows_organization_id_idx" ON "follows" ("organization_id");
CREATE INDEX "follows_person_id_idx" ON "follows" ("person_id");
CREATE INDEX "follows_product_id_idx" ON "follows" ("product_id");
CREATE INDEX "product_uses_product_id_position_idx" ON "product_uses" ("product_id","position");
CREATE INDEX "product_uses_topic_id_idx" ON "product_uses" ("topic_id");
ALTER TABLE "brand_topic_words" ADD CONSTRAINT "brand_topic_words_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "brand_topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "brand_topics" ADD CONSTRAINT "brand_topics_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "courses" ADD CONSTRAINT "courses_brand_topic_id_fkey" FOREIGN KEY ("brand_topic_id") REFERENCES "brand_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "follows" ADD CONSTRAINT "follows_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_use_words" ADD CONSTRAINT "product_use_words_use_id_fkey" FOREIGN KEY ("use_id") REFERENCES "product_uses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_uses" ADD CONSTRAINT "product_uses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_uses" ADD CONSTRAINT "product_uses_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "brand_topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "product_words" ADD CONSTRAINT "product_words_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A shelf's name in each language becomes the topic its ideas are on, under the shelf's id.
INSERT INTO brand_topics (id, organization_id, position, created_at, updated_at)
SELECT shelf.id, shelf.organization_id,
  row_number() OVER (PARTITION BY shelf.organization_id ORDER BY shelf.position, shelf.id) - 1,
  shelf.created_at, shelf.updated_at
FROM academy_shelves shelf
WHERE EXISTS (SELECT 1 FROM academy_shelf_titles title WHERE title.shelf_id = shelf.id)
  AND EXISTS (SELECT 1 FROM academy_courses place WHERE place.shelf_id = shelf.id AND place.kind = 'idea');

INSERT INTO brand_topic_words (topic_id, language, name)
SELECT topic.id, title.language, title.title
FROM academy_shelf_titles title JOIN brand_topics topic ON topic.id = title.shelf_id;

UPDATE courses course SET brand_topic_id = topic.id
FROM academy_courses place JOIN brand_topics topic ON topic.id = place.shelf_id
WHERE place.course_id = course.id AND place.kind = 'idea' AND place.original_id IS NULL;

-- A place was one of its shelf's. It's now one of the page's ideas, or of its product's how-to courses.
UPDATE academy_courses place SET position = ranked.position
FROM (
  SELECT listed.course_id,
    row_number() OVER (
      PARTITION BY shelf.organization_id, listed.kind,
        CASE WHEN listed.kind = 'howTo' THEN listed.product_id END
      ORDER BY shelf.position, shelf.id, listed.position, listed.course_id
    ) - 1 AS position
  FROM academy_courses listed JOIN academy_shelves shelf ON shelf.id = listed.shelf_id
  WHERE listed.original_id IS NULL AND listed.position IS NOT NULL
) ranked
WHERE ranked.course_id = place.course_id AND ranked.position <> place.position;

INSERT INTO product_words (product_id, language, line, edited_at)
SELECT DISTINCT ON (product.id, page.language)
  product.id, page.language, said.entry ->> 'line', page.edited_at
FROM brand_pages page
CROSS JOIN LATERAL jsonb_array_elements(page.product_lines) WITH ORDINALITY said (entry, place)
JOIN products product
  ON product.id::text = said.entry ->> 'productId' AND product.organization_id = page.organization_id
WHERE said.entry ->> 'line' <> ''
ORDER BY product.id, page.language, said.place;

UPDATE products product SET position = listed.place - 1
FROM (
  SELECT DISTINCT ON (page.organization_id, said.entry ->> 'productId')
    page.organization_id, said.entry ->> 'productId' AS product_id, said.place
  FROM brand_pages page
  JOIN brand_sites site
    ON site.organization_id = page.organization_id AND site.languages[1] = page.language
  CROSS JOIN LATERAL jsonb_array_elements(page.product_lines) WITH ORDINALITY said (entry, place)
  ORDER BY page.organization_id, said.entry ->> 'productId', said.place
) listed
WHERE product.id::text = listed.product_id AND product.organization_id = listed.organization_id;

INSERT INTO follows (user_id, organization_id, followed_at, seen_at)
SELECT user_id, organization_id, followed_at, news_seen_at
FROM brand_people WHERE followed_at IS NOT NULL;

-- What a last team's page had goes to the company that keeps it, until it's given back.
INSERT INTO follows (user_id, organization_id, followed_at, seen_at)
SELECT kept.user_id, handover.hidden_id, kept.followed_at, kept.news_seen_at
FROM brand_handover_agreements kept JOIN brand_handovers handover ON handover.id = kept.handover_id
WHERE kept.followed_at IS NOT NULL;

-- The page's history says the same in the new shapes, so an old change can still be read and undone.
UPDATE content_fixes fix SET changes = moved.changes
FROM (
  SELECT stored.id, jsonb_agg(part.change ORDER BY listed.place, part.rank, part.change ->> 'id') AS changes
  FROM content_fixes stored
  CROSS JOIN LATERAL jsonb_array_elements(stored.changes) WITH ORDINALITY listed (change, place)
  LEFT JOIN brand_pages page
    ON listed.change ->> 'model' = 'BrandPage' AND page.id::text = listed.change ->> 'id'
  CROSS JOIN LATERAL (
    SELECT field IS NOT NULL AS found, field -> 'before' AS before, field -> 'after' AS after
    FROM (SELECT 1) one
    LEFT JOIN LATERAL jsonb_array_elements(
      CASE WHEN listed.change ->> 'model' = 'BrandPage' THEN listed.change -> 'fields' ELSE '[]' END
    ) field ON field ->> 'field' = 'productLines'
  ) lines
  CROSS JOIN LATERAL (
    -- What isn't about products, under its new name.
    SELECT 0 AS rank, CASE
      WHEN listed.change ->> 'model' = 'AcademyShelf' AND listed.change ->> 'op' = 'setCourses'
        THEN listed.change || jsonb_build_object('model', 'BrandPage', 'id', stored.unit_id)
      WHEN listed.change ->> 'model' = 'AcademyShelf'
        THEN listed.change || jsonb_build_object('model', 'BrandTopic')
      WHEN lines.found THEN jsonb_set(listed.change, '{fields}', (
        SELECT COALESCE(jsonb_agg(field), '[]') FROM jsonb_array_elements(listed.change -> 'fields') field
        WHERE field ->> 'field' <> 'productLines'
      ))
      ELSE listed.change
    END AS change
    UNION ALL
    SELECT 1, jsonb_build_object(
      'model', 'ProductWord', 'op', 'set', 'id', product.id, 'roots', '{}'::jsonb,
      'fields', jsonb_build_array(jsonb_build_object(
        'field', page.language,
        'before', CASE WHEN product.was IS NOT NULL
          THEN jsonb_build_object('about', NULL, 'line', product.was) END,
        'after', CASE WHEN product.said IS NOT NULL
          THEN jsonb_build_object('about', NULL, 'line', product.said) END
      ))
    )
    FROM (
      SELECT COALESCE(was.entry ->> 'productId', said.entry ->> 'productId') AS id,
        was.entry ->> 'line' AS was, said.entry ->> 'line' AS said
      FROM jsonb_array_elements(CASE WHEN lines.found THEN lines.before ELSE '[]' END) was (entry)
      FULL JOIN jsonb_array_elements(CASE WHEN lines.found THEN lines.after ELSE '[]' END) said (entry)
        ON was.entry ->> 'productId' = said.entry ->> 'productId'
    ) product
    WHERE page.id IS NOT NULL AND product.was IS DISTINCT FROM product.said
    UNION ALL
    SELECT 2, jsonb_build_object(
      'model', 'BrandPage', 'op', 'setProducts', 'id', page.id, 'roots', '{}'::jsonb,
      'fields', jsonb_build_array(jsonb_build_object(
        'field', 'setProducts', 'before', kept.before, 'after', kept.after
      ))
    )
    FROM (
      SELECT jsonb_agg(was.entry -> 'productId' ORDER BY was.place) AS before,
        jsonb_agg(was.entry -> 'productId' ORDER BY said.place) AS after
      FROM jsonb_array_elements(CASE WHEN lines.found THEN lines.before ELSE '[]' END)
        WITH ORDINALITY was (entry, place)
      JOIN jsonb_array_elements(CASE WHEN lines.found THEN lines.after ELSE '[]' END)
        WITH ORDINALITY said (entry, place)
        ON was.entry ->> 'productId' = said.entry ->> 'productId'
    ) kept
    WHERE page.id IS NOT NULL AND kept.before <> kept.after
  ) part
  WHERE EXISTS (
    SELECT 1 FROM jsonb_array_elements(stored.changes) named (change)
    WHERE named.change ->> 'model' = 'AcademyShelf' OR (
      named.change ->> 'model' = 'BrandPage'
      AND named.change -> 'fields' @> '[{"field": "productLines"}]'
    )
  )
  -- A change of nothing but the products' lines is only told by them.
  AND part.change -> 'fields' IS DISTINCT FROM '[]'::jsonb
  GROUP BY stored.id
) moved
WHERE moved.id = fix.id;
