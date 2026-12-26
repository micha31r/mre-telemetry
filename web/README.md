# Telemetry web

A website for the person who runs a telemetry instance. Visitors see a home
page. The owner logs in, then manages their projects, each project's service
keys and the items their apps sent. A summary shows the views or the visitors
for each day and tag, and clicking one of its groups shows only that group. The
layout of the home page, logging in and the account settings come from the
[auth screens](../../auth/web/README.md).

Debug mode, a switch in the settings, adds a form for adding items by hand.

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
| `BACKEND_URL` environment variable       | The telemetry service       |

`BACKEND_URL` is an address such as `https://telemetry-api.example.com`.
`vercel.json` forwards `/v1` to it and sends every other path to `index.html`.

## Passkeys

A passkey belongs to one website, so the telemetry service's `PASSKEY_RP_ID` and
`PASSKEY_ORIGIN` must match this site's address, such as `localhost` and
`http://localhost:5173` in development.
