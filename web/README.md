# Telemetry web

A website for the person who runs a telemetry instance. They log in with their
account, then manage their projects, each project's service keys and the items
their apps sent. Logging in and the account settings come from the
[auth screens](../../auth/web/README.md).

## Running it locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite forwards every `/v1` request to
`http://localhost:8000`, where the [telemetry service](../docs/usage.md) runs.

`npm run build` checks the types and builds the site into `dist`.

## Deploying

Create a Vercel project with these settings:

| Setting                                  | Value                       |
| ---------------------------------------- | --------------------------- |
| Root directory                           | `telemetry/web`             |
| Framework                                | Vite                        |
| Include files outside the root directory | On, the build uses auth/web |

`vercel.json` forwards `/v1` to the telemetry backend and sends every other
path to `index.html`.

## Passkeys

A passkey belongs to one website, so the telemetry backend's `PASSKEY_RP_ID`
and `PASSKEY_ORIGIN` must match this site's address.

| Setting          | Production                      | Development             |
| ---------------- | ------------------------------- | ----------------------- |
| `PASSKEY_RP_ID`  | `telemetry.example.com`         | `localhost`             |
| `PASSKEY_ORIGIN` | `https://telemetry.example.com` | `http://localhost:5173` |
