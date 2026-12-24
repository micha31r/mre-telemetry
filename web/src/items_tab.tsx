import {
  Button,
  Card,
  Chip,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  NumberField,
  Spinner,
  Table,
  TextArea,
  TextField,
} from "@heroui/react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";

import {
  ConfirmDeleteButton,
  ErrorAlert,
  SuccessAlert,
  readFormField,
  useAction,
} from "./action_helpers";
import { addItem, deleteItems, findItems, hasAnyFilter } from "./telemetry_api";
import type { FoundItems, Item, ItemFilters, NewItem, Tags } from "./telemetry_api";


const PAGE_SIZE = 50;

const LONGEST_LIFESPAN_DAYS = 36500;

const NO_FILTERS: ItemFilters = {
  name: null,
  tags: [],
  since: null,
  until: null,
};

const TAGS_JSON_PROBLEM = 'Write the tags as a JSON object, such as {"user": "42"}.';

/**
 * Holds the filters as the user entered them and the filters sent to the
 * backend, which always have an until.
 */
type ItemSearch = {
  enteredFilters: ItemFilters;
  queryFilters: ItemFilters;
  page: number;
};

type ShownItems = {
  search: ItemSearch;
  foundItems: FoundItems;
};

/**
 * Builds the search for the first page. When the filters have no until, it is
 * set to now and kept for every later page, so items that arrive while paging
 * do not shift the pages.
 */
function buildFirstPageSearch(enteredFilters: ItemFilters): ItemSearch {
  let until = enteredFilters.until;

  if (until === null) {
    until = new Date().toISOString();
  }

  return {
    enteredFilters,
    queryFilters: { ...enteredFilters, until },
    page: 1,
  };
}

export function ItemsTab({ projectId }: { projectId: string }) {
  const [requestedSearch, setRequestedSearch] = useState<ItemSearch>(() =>
    buildFirstPageSearch(NO_FILTERS),
  );
  const [shownItems, setShownItems] = useState<ShownItems | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [deletionNotice, setDeletionNotice] = useState<string | null>(null);

  useEffect(() => {
    // Only the newest request changes the state, so a slow older one cannot
    // replace the results, error or loading state of a newer search.
    let isLatestRequest = true;

    async function loadItems() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const foundItems = await findItems(
          projectId,
          requestedSearch.queryFilters,
          requestedSearch.page,
          PAGE_SIZE,
        );

        if (isLatestRequest) {
          setShownItems({ search: requestedSearch, foundItems });
        }
      } catch (error) {
        if (isLatestRequest) {
          setShownItems(null);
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
  }, [projectId, requestedSearch]);

  function search(enteredFilters: ItemFilters) {
    setDeletionNotice(null);
    setRequestedSearch(buildFirstPageSearch(enteredFilters));
  }

  function showPage(shownSearch: ItemSearch, page: number) {
    setRequestedSearch({ ...shownSearch, page });
  }

  function reloadFirstPage() {
    setRequestedSearch(buildFirstPageSearch(requestedSearch.enteredFilters));
  }

  return (
    <div className="flex flex-col gap-6">
      <FiltersCard onSearch={search} />
      <Card>
        <Card.Header>
          <Card.Title>Items</Card.Title>
          <Card.Description>Newest first.</Card.Description>
        </Card.Header>
        <Card.Content className="flex flex-col gap-4">
          <ErrorAlert error={loadError} />
          <SuccessAlert message={deletionNotice} />
          {shownItems === null ? null : (
            <>
              <DeleteShownItemsButton
                projectId={projectId}
                shownItems={shownItems}
                isDisabled={isLoading}
                onItemsDeleted={(deletedCount) => {
                  setDeletionNotice(`Deleted ${describeItemCount(deletedCount)}.`);
                  reloadFirstPage();
                }}
              />
              <ItemTable
                foundItems={shownItems.foundItems}
                page={shownItems.search.page}
                isLoading={isLoading}
                onShowPage={(page) => showPage(shownItems.search, page)}
              />
            </>
          )}
          {shownItems === null && isLoading ? <Spinner /> : null}
        </Card.Content>
      </Card>
      <AddItemCard projectId={projectId} onItemAdded={reloadFirstPage} />
    </div>
  );
}

type DeleteShownItemsButtonProps = {
  projectId: string;
  shownItems: ShownItems;
  isDisabled: boolean;
  onItemsDeleted: (deletedCount: number) => void;
};

/**
 * Deletes with the exact filters, until included, of the search whose results
 * are shown, so it deletes the items the dialog counts.
 */
function DeleteShownItemsButton({
  projectId,
  shownItems,
  isDisabled,
  onItemsDeleted,
}: DeleteShownItemsButtonProps) {
  const shownSearch = shownItems.search;
  const matchingCount = shownItems.foundItems.total;
  const hasUserFilter = hasAnyFilter(shownSearch.enteredFilters);

  async function deleteShownItems() {
    const deletedCount = await deleteItems(projectId, shownSearch.queryFilters);
    onItemsDeleted(deletedCount);
  }

  return (
    <div>
      <ConfirmDeleteButton
        buttonLabel="Delete matching"
        heading="Delete the matching items?"
        isDisabled={isDisabled || !hasUserFilter}
        onConfirm={deleteShownItems}
      >
        <p>This deletes {describeItemCount(matchingCount)} that match the search shown.</p>
      </ConfirmDeleteButton>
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

function FiltersCard({ onSearch }: { onSearch: (filters: ItemFilters) => void }) {
  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const name = readFormField(fields, "name").trim();

    const filters: ItemFilters = {
      name: name === "" ? null : name,
      tags: splitIntoLines(readFormField(fields, "tags")),
      since: toIsoDateTime(readFormField(fields, "since")),
      until: toIsoDateTime(readFormField(fields, "until")),
    };

    onSearch(filters);
  }

  return (
    <Card>
      <Card.Header>
        <Card.Title>Filters</Card.Title>
      </Card.Header>
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField name="name">
            <Label>Name</Label>
            <Input />
          </TextField>
          <TextField name="tags" validate={findTagFiltersProblem}>
            <Label>Tags</Label>
            <TextArea placeholder="user:42" />
            <Description>One key:value on each line. Items must match all of them.</Description>
            <FieldError />
          </TextField>
          <div className="flex flex-wrap gap-4">
            <TextField name="since" type="datetime-local">
              <Label>Since</Label>
              <Input />
            </TextField>
            <TextField name="until" type="datetime-local">
              <Label>Until</Label>
              <Input />
            </TextField>
          </div>
          <div>
            <Button type="submit">Search</Button>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}

type ItemTableProps = {
  foundItems: FoundItems;
  page: number;
  isLoading: boolean;
  onShowPage: (page: number) => void;
};

function ItemTable({ foundItems, page, isLoading, onShowPage }: ItemTableProps) {
  const pageCount = Math.max(1, Math.ceil(foundItems.total / PAGE_SIZE));
  const hasPreviousPage = page > 1;
  const hasNextPage = page < pageCount;

  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Items">
          <Table.Header>
            <Table.Column>Time</Table.Column>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>Tags</Table.Column>
            <Table.Column>Details</Table.Column>
            <Table.Column>Lifespan</Table.Column>
          </Table.Header>
          <Table.Body renderEmptyState={() => "No items match."}>
            {foundItems.items.map((item, index) => (
              <ItemRow key={`${page}-${index}`} rowId={`${page}-${index}`} item={item} />
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
      <Table.Footer className="flex flex-wrap items-center justify-between gap-4">
        <span>
          Page {page} of {pageCount}, {describeItemCount(foundItems.total)} in total
        </span>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            isDisabled={!hasPreviousPage || isLoading}
            onPress={() => onShowPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            size="sm"
            variant="secondary"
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

function formatLifespan(lifespanDays: number | null): string {
  if (lifespanDays === null) {
    return "Forever";
  }

  if (lifespanDays === 1) {
    return "1 day";
  }

  return `${lifespanDays} days`;
}

function ItemRow({ rowId, item }: { rowId: string; item: Item }) {
  const tagEntries = Object.entries(item.tags);
  const time = new Date(item.timestamp).toLocaleString();

  return (
    <Table.Row id={rowId}>
      <Table.Cell>{time}</Table.Cell>
      <Table.Cell>{item.name}</Table.Cell>
      <Table.Cell>
        <div className="flex flex-wrap gap-1">
          {tagEntries.map(([tagName, tagValue]) => (
            <Chip key={tagName} size="sm">
              {tagName}: {tagValue}
            </Chip>
          ))}
        </div>
      </Table.Cell>
      <Table.Cell>{item.details}</Table.Cell>
      <Table.Cell>{formatLifespan(item.lifespan)}</Table.Cell>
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
    name: readFormField(fields, "name"),
  };

  const tagsText = readFormField(fields, "tags");
  const details = readFormField(fields, "details");
  const lifespanText = readFormField(fields, "lifespan");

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

type AddItemCardProps = {
  projectId: string;
  onItemAdded: () => void;
};

function AddItemCard({ projectId, onItemAdded }: AddItemCardProps) {
  const adding = useAction();
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const newItem = readNewItem(new FormData(form));
    setNotice(null);

    await adding.run(async () => {
      await addItem(projectId, newItem);
      form.reset();
      setNotice("Added the item.");
      onItemAdded();
    });
  }

  return (
    <Card>
      <Card.Header>
        <Card.Title>Add an item</Card.Title>
        <Card.Description>Its time is now.</Card.Description>
      </Card.Header>
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField isRequired name="name">
            <Label>Name</Label>
            <Input />
            <FieldError />
          </TextField>
          <TextField name="tags" validate={findTagsJsonProblem}>
            <Label>Tags</Label>
            <TextArea placeholder='{"user": "42"}' />
            <Description>A JSON object of text or number values.</Description>
            <FieldError />
          </TextField>
          <TextField name="details">
            <Label>Details</Label>
            <TextArea />
          </TextField>
          <NumberField
            name="lifespan"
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
            <Description>Leave it empty to keep the item forever.</Description>
            <FieldError />
          </NumberField>
          <ErrorAlert error={adding.error} />
          <SuccessAlert message={notice} />
          <div>
            <Button type="submit" isPending={adding.isPending}>
              Add item
            </Button>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}
