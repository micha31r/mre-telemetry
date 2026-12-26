# Telemetry

Collects page views, clicks, logs and measurements from any app, through an API.

```text
mre-telemetry/
├── app/
│   ├── main.py             # starts the API
│   ├── authentication.py   # checks service keys
│   ├── schemas.py          # what requests send and return
│   ├── replace_master_key.py  # run by hand
│   ├── routes/             # one file for each group of requests
│   └── services/           # the work behind each request
├── database/               # creates the tables, in order
├── docs/
├── tests/
└── web/                    # a web app to browse projects and items
```

Accounts, two-factor authentication and the database connection come from the
[auth library](https://github.com/micha31r/mre-core/blob/main/auth/README.md).

- [Usage](docs/usage.md): deploying your own copy, examples and changing it
- [Architecture](docs/architecture.md): how it works
- [Contracts](docs/contracts.md): every request, field and limit
