CREATE TABLE accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Always lowercase, so one address cannot sign up twice.
    email text NOT NULL UNIQUE,
    password_hash text NOT NULL
);

CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);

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
