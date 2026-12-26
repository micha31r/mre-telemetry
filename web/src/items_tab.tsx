import { Funnel, Plus } from "@gravity-ui/icons";
import {
  Button,
  Chip,
  Description,
  EmptyState,
  FieldError,
  Input,
  Label,
  NumberField,
  Table,
  TextArea,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  toast,
} from "@heroui/react";
import { ErrorAlert, FormDialog, readField, useDebugMode } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { renderLoadingRows } from "./loading_rows";
import { SummaryCards } from "./summary_cards";
import { addItem, deleteItems, findItems, hasAnyFilter } from "./telemetry_api";
import type {
  FoundItems,
  Item,
  ItemFilters,
  NewItem,
  Tags,
  ViewingMode,
} from "./telemetry_api";


const PAGE_SIZE = 10;

const LONGEST_LIFESPAN_DAYS = 36500;

const NO_FILTERS: ItemFilters = {
  name: null,
  tags: [],
  since: null,
  until: null,
};

const TAGS_JSON_PROBLEM = 'Write the tags as a JSON object, such as {"user": "42"}.';

type ItemSearch = {
  // As the user entered them, so until can be null.
  enteredFilters: ItemFilters;

  // Always have an until, so items that arrive later do not shift the pages and
  // are not deleted with the ones shown.
  queryFilters: ItemFilters;
  page: number;
};

function startSearch(enteredFilters: ItemFilters): ItemSearch {
  const until = enteredFilters.until ?? new Date().toISOString();

  return {
    enteredFilters,
    queryFilters: { ...enteredFilters, until },
    page: 1,
  };
}

export function ItemsTab({ projectId }: { projectId: string }) {
  const isDebugMode = useDebugMode();
  const [viewingMode, setViewingMode] = useState<ViewingMode>("views");
  const [search, setSearch] = useState(() => startSearch(NO_FILTERS));
  const [foundItems, setFoundItems] = useState<FoundItems | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  useEffect(() => {
    // Only the newest request changes the state, so a slow older one cannot
    // replace the results, error or loading state of a newer search.
    let isLatestRequest = true;

    async function loadItems() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const loadedItems = await findItems(
          projectId,
          search.queryFilters,
          search.page,
          PAGE_SIZE,
        );

        if (isLatestRequest) {
          setFoundItems(loadedItems);
        }
      } catch (error) {
        if (isLatestRequest) {
          setFoundItems(null);
          setLoadError(error);
        }
      } finally {
        if (isLatestRequest) {
          setIsLoading(false);
        }
      }
    }

    loadItems();

    return () => {
      isLatestRequest = false;
    };
  }, [projectId, search]);

  const hasFilters = hasAnyFilter(search.enteredFilters);

  function showFirstPage() {
    setSearch(startSearch(search.enteredFilters));
  }

  function filterByGroup(tagName: string | null, value: string) {
    const filters = search.enteredFilters;

    if (tagName === null) {
      setSearch(startSearch({ ...filters, name: value }));
    } else {
      const tags = new Set([...filters.tags, `${tagName}:${value}`]);
      setSearch(startSearch({ ...filters, tags: [...tags] }));
    }
  }

  async function deleteMatchingItems() {
    const deletedCount = await deleteItems(projectId, search.queryFilters);
    toast.success(`Deleted ${describeItemCount(deletedCount)}.`);
    showFirstPage();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <FilterDialog
          filters={search.enteredFilters}
          onFilter={(filters) => setSearch(startSearch(filters))}
        />
        {describeFilters(search.enteredFilters).map((filter) => (
          <Chip key={filter}>{filter}</Chip>
        ))}
        {hasFilters ? (
          <Button size="sm" variant="ghost" onPress={() => setSearch(startSearch(NO_FILTERS))}>
            Clear
          </Button>
        ) : null}
        <ToggleButtonGroup
          disallowEmptySelection
          aria-label="Viewing mode"
          className="ms-auto"
          selectionMode="single"
          selectedKeys={[viewingMode]}
          onSelectionChange={([mode]) => setViewingMode(mode as ViewingMode)}
        >
          <ToggleButton id="views">Views</ToggleButton>
          <ToggleButton id="visitors">
            <ToggleButtonGroup.Separator />
            Visitors
          </ToggleButton>
        </ToggleButtonGroup>
      </div>
      <SummaryCards
        projectId={projectId}
        filters={search.queryFilters}
        viewingMode={viewingMode}
        onSelectGroup={filterByGroup}
      />
      <ErrorAlert error={loadError} />
      {foundItems === null && loadError !== null ? null : (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Typography type="h2" className="text-base">
              Items
            </Typography>
            {foundItems === null ? null : (
              <Chip size="sm">{foundItems.total.toLocaleString()}</Chip>
            )}
            <div className="ms-auto flex flex-wrap gap-2">
              {hasFilters && foundItems !== null ? (
                <FormDialog
                  trigger={
                    <Button
                      size="sm"
                      variant="danger-soft"
                      isDisabled={isLoading || foundItems.total === 0}
                    >
                      Delete matching
                    </Button>
                  }
                  title="Delete the matching items?"
                  description={`This deletes ${describeItemCount(foundItems.total)}.`}
                  submitLabel="Delete"
                  submitVariant="danger"
                  onSubmit={deleteMatchingItems}
                />
              ) : null}
              {isDebugMode ? (
                <AddItemDialog projectId={projectId} onItemAdded={showFirstPage} />
              ) : null}
            </div>
          </div>
          <ItemTable
            foundItems={foundItems}
            page={search.page}
            isLoading={isLoading}
            emptyText={hasFilters ? "No items match the filters." : "This project has no items yet."}
            onShowPage={(page) => setSearch({ ...search, page })}
          />
        </section>
      )}
    </div>
  );
}

function describeItemCount(itemCount: number): string {
  if (itemCount === 1) {
    return "1 item";
  }

  return `${itemCount} items`;
}

function findTagFiltersProblem(text: string): string | null {
  const lines = splitIntoLines(text);

  for (const line of lines) {
    const colonIndex = line.indexOf(":");

    if (colonIndex < 1) {
      return `Write "${line}" as key:value.`;
    }
  }

  return null;
}

function splitIntoLines(text: string): string[] {
  const lines = text.split("\n");
  const trimmedLines = lines.map((line) => line.trim());
  return trimmedLines.filter((line) => line !== "");
}

/**
 * Turns a datetime-local value, which is in the browser's time zone, into an
 * ISO date-time with a time zone. Returns null for an empty value.
 */
function toIsoDateTime(localDateTime: string): string | null {
  if (localDateTime === "") {
    return null;
  }

  return new Date(localDateTime).toISOString();
}

function toLocalDateTime(isoDateTime: string | null): string {
  if (isoDateTime === null) {
    return "";
  }

  const date = new Date(isoDateTime);
  const offsetMilliseconds = date.getTimezoneOffset() * 60 * 1000;
  const localDate = new Date(date.getTime() - offsetMilliseconds);
  return localDate.toISOString().slice(0, "2026-01-31T09:30".length);
}

function describeFilters(filters: ItemFilters): string[] {
  const descriptions: string[] = [];

  if (filters.name !== null) {
    descriptions.push(`Name: ${filters.name}`);
  }

  descriptions.push(...filters.tags);

  if (filters.since !== null) {
    descriptions.push(`Since ${formatTime(filters.since)}`);
  }

  if (filters.until !== null) {
    descriptions.push(`Until ${formatTime(filters.until)}`);
  }

  return descriptions;
}

type FilterDialogProps = {
  filters: ItemFilters;
  onFilter: (filters: ItemFilters) => void;
};

function FilterDialog({ filters, onFilter }: FilterDialogProps) {
  async function applyFilters(fields: FormData) {
    const name = readField(fields, "name").trim();

    onFilter({
      name: name === "" ? null : name,
      tags: splitIntoLines(readField(fields, "tags")),
      since: toIsoDateTime(readField(fields, "since")),
      until: toIsoDateTime(readField(fields, "until")),
    });
  }

  return (
    <FormDialog
      trigger={
        <Button variant="tertiary">
          <Funnel />
          Filter
        </Button>
      }
      title="Filter the items"
      submitLabel="Show items"
      onSubmit={applyFilters}
    >
      <TextField name="name" variant="secondary" defaultValue={filters.name ?? ""}>
        <Label>Name</Label>
        <Input />
      </TextField>
      <TextField
        name="tags"
        variant="secondary"
        defaultValue={filters.tags.join("\n")}
        validate={findTagFiltersProblem}
      >
        <Label>Tags</Label>
        <TextArea placeholder="user:42" />
        <Description className="text-pretty">
          One key:value per line. Items must match all of them.
        </Description>
        <FieldError />
      </TextField>
      <TextField
        name="since"
        type="datetime-local"
        variant="secondary"
        defaultValue={toLocalDateTime(filters.since)}
      >
        <Label>Since</Label>
        <Input />
      </TextField>
      <TextField
        name="until"
        type="datetime-local"
        variant="secondary"
        defaultValue={toLocalDateTime(filters.until)}
      >
        <Label>Until</Label>
        <Input />
      </TextField>
    </FormDialog>
  );
}

type ItemTableProps = {
  // Null while they load.
  foundItems: FoundItems | null;
  page: number;
  isLoading: boolean;
  emptyText: string;
  onShowPage: (page: number) => void;
};

function ItemTable({ foundItems, page, isLoading, emptyText, onShowPage }: ItemTableProps) {
  const pageCount = Math.max(1, Math.ceil((foundItems?.total ?? 0) / PAGE_SIZE));
  const hasPreviousPage = page > 1;
  const hasNextPage = page < pageCount;

  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Items">
          <Table.Header>
            <Table.Column isRowHeader>Item</Table.Column>
            <Table.Column className="text-end">Time</Table.Column>
          </Table.Header>
          <Table.Body
            renderEmptyState={() => (
              <EmptyState className="py-10 text-center">{emptyText}</EmptyState>
            )}
          >
            {foundItems?.items.map((item, index) => (
              <ItemRow key={`${page}-${index}`} rowId={`${page}-${index}`} item={item} />
            )) ?? renderLoadingRows(2)}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
      <Table.Footer className="flex flex-wrap items-center justify-between gap-4">
        <span className="text-sm text-muted">
          Page {page} of {pageCount}
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="tertiary"
            isDisabled={!hasPreviousPage || isLoading}
            onPress={() => onShowPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="tertiary"
            isDisabled={!hasNextPage || isLoading}
            onPress={() => onShowPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </Table.Footer>
    </Table>
  );
}

function describeLifespan(lifespanDays: number): string {
  if (lifespanDays === 1) {
    return "Kept for 1 day";
  }

  return `Kept for ${lifespanDays} days`;
}

function formatTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ItemRow({ rowId, item }: { rowId: string; item: Item }) {
  const tagEntries = Object.entries(item.tags);

  return (
    <Table.Row id={rowId}>
      <Table.Cell className="wrap-anywhere">
        <div className="flex flex-wrap items-center gap-1">
          <span className="me-1 font-medium">{item.name}</span>
          {tagEntries.map(([tagName, tagValue]) => (
            <Chip key={tagName} size="sm">
              {tagName}: {tagValue}
            </Chip>
          ))}
        </div>
        {item.details === null ? null : <p className="mt-1 text-muted">{item.details}</p>}
      </Table.Cell>
      <Table.Cell className="text-end align-top whitespace-nowrap tabular-nums">
        {formatTime(item.timestamp)}
        {item.lifespan === null ? null : (
          <p className="text-xs text-muted">{describeLifespan(item.lifespan)}</p>
        )}
      </Table.Cell>
    </Table.Row>
  );
}

function isTagValue(value: unknown): boolean {
  return typeof value === "string" || typeof value === "number";
}

function parseJsonOrNull(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function findTagsJsonProblem(text: string): string | null {
  if (text.trim() === "") {
    return null;
  }

  const parsedTags = parseJsonOrNull(text);
  const isPlainObject =
    typeof parsedTags === "object" && parsedTags !== null && !Array.isArray(parsedTags);

  if (!isPlainObject) {
    return TAGS_JSON_PROBLEM;
  }

  const tagValues = Object.values(parsedTags);

  if (!tagValues.every(isTagValue)) {
    return "Give each tag a text or number value.";
  }

  return null;
}

function readNewItem(fields: FormData): NewItem {
  const newItem: NewItem = {
    name: readField(fields, "name"),
  };

  const tagsText = readField(fields, "tags");
  const details = readField(fields, "details");
  const lifespanText = readField(fields, "lifespan");

  if (tagsText.trim() !== "") {
    newItem.tags = JSON.parse(tagsText) as Tags;
  }

  if (details !== "") {
    newItem.details = details;
  }

  if (lifespanText !== "") {
    newItem.lifespan = Number(lifespanText);
  }

  return newItem;
}

type AddItemDialogProps = {
  projectId: string;
  onItemAdded: () => void;
};

function AddItemDialog({ projectId, onItemAdded }: AddItemDialogProps) {
  async function add(fields: FormData) {
    await addItem(projectId, readNewItem(fields));
    toast.success("Added the item.");
    onItemAdded();
  }

  return (
    <FormDialog
      trigger={
        <Button size="sm" variant="tertiary">
          <Plus />
          Add an item
        </Button>
      }
      title="Add an item"
      submitLabel="Add item"
      onSubmit={add}
    >
      <TextField isRequired name="name" variant="secondary">
        <Label>Name</Label>
        <Input />
        <FieldError />
      </TextField>
      <TextField name="tags" variant="secondary" validate={findTagsJsonProblem}>
        <Label>Tags</Label>
        <TextArea placeholder='{"user": "42"}' />
        <Description>A JSON object of text or number values.</Description>
        <FieldError />
      </TextField>
      <TextField name="details" variant="secondary">
        <Label>Details</Label>
        <TextArea />
      </TextField>
      <NumberField
        name="lifespan"
        variant="secondary"
        minValue={1}
        maxValue={LONGEST_LIFESPAN_DAYS}
        formatOptions={{ maximumFractionDigits: 0 }}
      >
        <Label>Lifespan in days</Label>
        <NumberField.Group>
          <NumberField.DecrementButton />
          <NumberField.Input />
          <NumberField.IncrementButton />
        </NumberField.Group>
        <Description>Leave empty to keep it forever.</Description>
        <FieldError />
      </NumberField>
    </FormDialog>
  );
}
