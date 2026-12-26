from datetime import date, datetime, timezone
from typing import Annotated, Literal
from uuid import UUID

from mre_auth.schemas import Name, Text
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictInt


# A name and a value with a colon between them, such as "user:42".
TagFilter = Annotated[str, Field(pattern=r"^[^:\x00]+:[^\x00]*$")]

# Strict numbers refuse true and false, which Python counts as 1 and 0.
FiniteNumber = Annotated[float, Field(strict=True, allow_inf_nan=False)]
TagValue = Text | StrictInt | FiniteNumber

# Keeps every date, and the end of every lifespan, within the years that both
# Python and Postgres can hold.
EARLIEST_TIMESTAMP = datetime(1900, 1, 1, tzinfo=timezone.utc)
LATEST_TIMESTAMP = datetime(3000, 1, 1, tzinfo=timezone.utc)
LONGEST_LIFESPAN_DAYS = 36500


def get_current_time() -> datetime:
    return datetime.now(timezone.utc)


class CreateProjectRequest(BaseModel):
    name: Name
    encryption: bool = True


class Project(BaseModel):
    id: UUID
    name: str
    encryption: bool


class ProjectList(BaseModel):
    projects: list[Project]


class GenerateServiceKeyRequest(BaseModel):
    project_id: UUID
    name: Name
    can_delete: bool = False


class ServiceKey(BaseModel):
    id: UUID
    project_id: UUID
    name: str
    can_delete: bool


class GeneratedServiceKey(ServiceKey):
    service_key: str


class ServiceKeyList(BaseModel):
    keys: list[ServiceKey]


class Item(BaseModel):
    name: Name
    timestamp: AwareDatetime = Field(
        default_factory=get_current_time,
        ge=EARLIEST_TIMESTAMP,
        le=LATEST_TIMESTAMP,
    )
    tags: dict[Name, TagValue] = {}
    details: Text | None = None

    # In days, counted from the timestamp.
    lifespan: int | None = Field(default=None, strict=True, ge=1, le=LONGEST_LIFESPAN_DAYS)


class NewItem(Item):
    # An item whose ID the project already has is skipped, so an app can send a
    # request again without counting anything twice.
    id: UUID | None = None

    # Who the item came from, such as an account's ID. Only its hash is stored.
    visitor: Name | None = None

    # The visitor's browser. An item from a known bot is skipped.
    user_agent: Text | None = None


class AddItemsRequest(BaseModel):
    items: list[NewItem] = Field(max_length=1000)


class StoredItems(BaseModel):
    stored: int


class ItemFilters(BaseModel):
    # Refuses a misspelled filter. Ignoring it would delete more items than meant.
    model_config = ConfigDict(extra="forbid")

    name: Text | None = None
    tag: list[TagFilter] = []
    since: AwareDatetime | None = None
    until: AwareDatetime | None = None


class FindItemsRequest(ItemFilters):
    page: int = Field(default=1, ge=1, le=1_000_000)
    limit: int = Field(default=100, ge=1, le=1000)


class FoundItems(BaseModel):
    items: list[Item]
    total: int


class SummaryRequest(ItemFilters):
    # The tag to group by. Items are grouped by name if it is left out.
    group_by: Name | None = None

    # The tag whose numbers are added up.
    sum: Name | None = None

    # Decides which groups are shown, because there is a limit.
    order_by: Literal["count", "visitors", "sum"] = "count"

    # Where the days and months start, such as "Australia/Melbourne".
    time_zone: Text = "UTC"


class Counts(BaseModel):
    count: int
    visitors: int
    sum: float


class Period(Counts):
    start: date


class Group(Counts):
    # None for the items without the tag.
    value: str | None


class TagName(BaseModel):
    name: str
    has_numbers: bool


class Summary(BaseModel):
    # Fewer than the visitors of all days together, when some came back.
    visitors: int
    days: list[Period]
    months: list[Period]
    groups: list[Group]
    tags: list[TagName]


class DeletedItems(BaseModel):
    deleted: int
