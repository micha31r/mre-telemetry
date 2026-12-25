-- A keyed hash of who the item came from. Empty if the app did not say.
ALTER TABLE items ADD COLUMN visitor_hash bytea;

-- Apps can choose the ID of an item, so it only has to be unique in its project.
ALTER TABLE items DROP CONSTRAINT items_pkey, ADD PRIMARY KEY (project_id, id);
