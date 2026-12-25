-- Whether the key may also delete items. Other keys only add them.
ALTER TABLE service_keys ADD COLUMN can_delete boolean NOT NULL DEFAULT false;
