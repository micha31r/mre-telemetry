# Telemetry

Collects page views, clicks, logs and measurements from any app, through an API.

```text
telemetry/
├── app/
│   ├── main.py             # starts the API
│   ├── authentication.py   # checks session tokens and keys
│   ├── database.py         # connects to Postgres
│   ├── schemas.py          # what requests send and return
│   ├── replace_master_key.py
│   ├── routes/             # one file for each group of requests
│   └── services/           # the work behind each request
├── database/schema.sql
├── docs/
└── tests/
```

- [Usage](docs/usage.md): set up, deploying and examples
- [Architecture](docs/architecture.md): how it works
- [Contracts](docs/contracts.md): every request, field and limit
