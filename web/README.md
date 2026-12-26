# Telemetry web

A website for the person who runs a telemetry instance. Visitors see a home
page. The owner logs in, then manages their projects, each project's service
keys and the items their apps sent. A summary shows the views or the visitors
for each day and tag, and clicking one of its groups shows only that group. The
layout of the home page, logging in and the account settings come from
[mre-core](https://github.com/micha31r/mre-core).

Debug mode, a switch in the settings, adds a form for adding items by hand.

## Running it locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Vite forwards every `/v1` request to
`http://localhost:8000`, where the [telemetry service](../docs/usage.md) runs.

To use passkeys, set the service's `PASSKEY_RP_ID` to `localhost` and its
`PASSKEY_ORIGIN` to `http://localhost:5173`.

`npm run build` checks the types and builds the site into `dist`.

## Deploying

[Usage](../docs/usage.md#deploying-your-own-copy) has the steps, for the service
and the website.
