CREATE TABLE projects (
    id uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    name text NOT NULL,

    -- Empty for a project without encryption.
    encrypted_workspace_key bytea
);

CREATE TABLE service_keys (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects ON DELETE CASCADE,
    name text NOT NULL,
    key_hash bytea NOT NULL UNIQUE
);

CREATE TABLE items (
    id uuid PRIMARY KEY,
    project_id uuid NOT NULL REFERENCES projects ON DELETE CASCADE,
    name text NOT NULL,
    timestamp timestamptz NOT NULL,
    tags jsonb NOT NULL,

    -- The project's encryption setting decides which of these two is filled in.
    details text,
    encrypted_details bytea,

    -- Empty for an item that is kept forever.
    expires_at timestamptz
);

CREATE INDEX items_by_project_and_time ON items (project_id, timestamp, id);
