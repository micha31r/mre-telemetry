from auth_library.errors import report_bad_input
from auth_library.routes import router as auth_router
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError

from app.routes import items, projects, service_keys


app = FastAPI(title="Telemetry")

app.exception_handler(RequestValidationError)(report_bad_input)

app.include_router(auth_router)
app.include_router(projects.router)
app.include_router(service_keys.router)
app.include_router(items.router)
