from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.routes import accounts, items, projects, service_keys


app = FastAPI(title="Telemetry")

app.include_router(accounts.router)
app.include_router(projects.router)
app.include_router(service_keys.router)
app.include_router(items.router)


@app.exception_handler(RequestValidationError)
def report_bad_input(request: Request, error: RequestValidationError) -> JSONResponse:
    """
    Return where the input is wrong and why, without the input itself. It can hold
    a password or private details.
    """
    problems = []

    for problem in error.errors():
        location_and_reason = {
            "loc": problem["loc"],
            "msg": problem["msg"],
        }
        problems.append(location_and_reason)

    return JSONResponse({"detail": problems}, status_code=422)
