import { Card, EmptyState, ListBox, Select, Skeleton, Table, Tooltip } from "@heroui/react";
import { ErrorAlert } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { summariseItems } from "./telemetry_api";
import type { Counts, ItemFilters, Summary, ViewingMode } from "./telemetry_api";


// With more days than this, each bar of the chart is a month.
const MOST_DAY_BARS = 92;

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const MOST_GROUPS = 100;

// Holds the choices that the numbers were loaded with, because the selects can
// already show newer ones.
type ShownSummary = Summary & {
  groupBy: string | null;
  sumTag: string | null;
  viewingMode: ViewingMode;
};

/**
 * What the cards show: the views, the visitors, or the sum of a tag.
 */
type Measure = {
  unit: string;
  title: string;
  total: number;
  read: (counts: Counts) => number;
};

function chooseMeasure(summary: ShownSummary): Measure {
  const { days, sumTag, viewingMode, visitors } = summary;

  if (viewingMode === "visitors") {
    return {
      unit: "visitors",
      title: "Visitors",
      total: visitors,
      read: (counts) => counts.visitors,
    };
  }

  if (sumTag !== null) {
    return {
      unit: sumTag,
      title: sumTag,
      total: days.reduce((total, day) => total + day.sum, 0),
      read: (counts) => counts.sum,
    };
  }

  return {
    unit: "views",
    title: "Views",
    total: days.reduce((total, day) => total + day.count, 0),
    read: (counts) => counts.count,
  };
}

type SummaryCardsProps = {
  projectId: string;
  filters: ItemFilters;
  viewingMode: ViewingMode;

  // Shows only the items with this value of the tag, or with this name if the tag is null.
  onSelectGroup: (tagName: string | null, value: string) => void;
};

export function SummaryCards({
  projectId,
  filters,
  viewingMode,
  onSelectGroup,
}: SummaryCardsProps) {
  const [groupBy, setGroupBy] = useState<string | null>(null);
  const [sumTag, setSumTag] = useState<string | null>(null);
  const [summary, setSummary] = useState<ShownSummary | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);

  useEffect(() => {
    // A slow older request must not replace the numbers of a newer one.
    let isLatestRequest = true;

    async function loadSummary() {
      setLoadError(null);

      try {
        const loadedSummary = await summariseItems(
          projectId,
          filters,
          groupBy,
          sumTag,
          viewingMode,
        );

        if (isLatestRequest) {
          setSummary({ ...loadedSummary, groupBy, sumTag, viewingMode });
        }
      } catch (error) {
        if (isLatestRequest) {
          setLoadError(error);
        }
      }
    }

    loadSummary();

    return () => {
      isLatestRequest = false;
    };
  }, [projectId, filters, groupBy, sumTag, viewingMode]);

  if (summary === null && loadError === null) {
    return (
      <Card>
        <Skeleton className="h-11 w-32" />
        <Skeleton className="h-44" />
      </Card>
    );
  }

  if (summary === null || summary.days.length === 0) {
    return <ErrorAlert error={loadError} />;
  }

  const numberTags = summary.tags.filter((tag) => tag.has_numbers);
  const measure = chooseMeasure(summary);

  if (summary.viewingMode === "visitors" && summary.visitors === 0) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorAlert error={loadError} />
        <Card>
          <EmptyState className="py-10 text-center">These items have no visitors.</EmptyState>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ErrorAlert error={loadError} />
      <Card>
        <Card.Header className="flex-row flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-muted">{measure.title}</p>
            <p className="text-2xl font-semibold">{formatNumber(measure.total)}</p>
          </div>
          {viewingMode === "visitors" ? null : (
            <TagSelect
              label="Add up"
              noTagLabel="Number of views"
              tagPrefix="Total "
              tagNames={numberTags.map((tag) => tag.name)}
              selectedTag={sumTag}
              onSelect={setSumTag}
            />
          )}
        </Card.Header>
        <Card.Content>
          <PeriodChart summary={summary} measure={measure} />
        </Card.Content>
      </Card>
      <Card>
        <Card.Header className="flex-row items-center justify-between gap-4">
          <Card.Title>Groups</Card.Title>
          <TagSelect
            label="Group by"
            noTagLabel="By item name"
            tagPrefix="By "
            tagNames={summary.tags.map((tag) => tag.name)}
            selectedTag={groupBy}
            onSelect={setGroupBy}
          />
        </Card.Header>
        <Card.Content>
          <GroupTable summary={summary} measure={measure} onSelect={onSelectGroup} />
        </Card.Content>
      </Card>
    </div>
  );
}

type TagSelectProps = {
  label: string;
  noTagLabel: string;

  // Goes before the name of each tag.
  tagPrefix: string;
  tagNames: string[];
  selectedTag: string | null;
  onSelect: (tagName: string | null) => void;
};

function TagSelect({
  label,
  noTagLabel,
  tagPrefix,
  tagNames,
  selectedTag,
  onSelect,
}: TagSelectProps) {
  // Keeps the choice when the newest search has no item with the tag.
  const shownTagNames = [...tagNames];

  if (selectedTag !== null && !tagNames.includes(selectedTag)) {
    shownTagNames.push(selectedTag);
  }

  // A tag can have any name, so the prefix keeps it apart from "none".
  return (
    <Select
      aria-label={label}
      className="min-w-44"
      variant="secondary"
      value={selectedTag === null ? "none" : `tag:${selectedTag}`}
      onChange={(key) => onSelect(key === "none" ? null : String(key).slice("tag:".length))}
    >
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          <ListBox.Item id="none" textValue={noTagLabel}>
            {noTagLabel}
          </ListBox.Item>
          {shownTagNames.map((tagName) => (
            <ListBox.Item
              key={tagName}
              id={`tag:${tagName}`}
              textValue={`${tagPrefix}${tagName}`}
            >
              {tagPrefix}
              {tagName}
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

function formatNumber(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

type SummaryProps = {
  summary: ShownSummary;
  measure: Measure;
};

type GroupTableProps = SummaryProps & {
  onSelect: SummaryCardsProps["onSelectGroup"];
};

function GroupTable({ summary, measure, onSelect }: GroupTableProps) {
  const { groups, groupBy } = summary;

  return (
    <>
      <Table variant="secondary">
        <Table.ScrollContainer className="max-h-64 overflow-y-auto">
          <Table.Content aria-label="Groups">
            <Table.Header>
              <Table.Column isRowHeader>{groupBy ?? "Item name"}</Table.Column>
              <Table.Column className="text-end">{measure.title}</Table.Column>
            </Table.Header>
            <Table.Body>
              {groups.map((group, index) => {
                const { value } = group;
                const selectGroup = value === null ? undefined : () => onSelect(groupBy, value);

                return (
                  <Table.Row
                    key={index}
                    className={selectGroup && "cursor-(--cursor-interactive)"}
                    id={index}
                    onAction={selectGroup}
                  >
                    <Table.Cell className="wrap-anywhere">{value ?? "Without this tag"}</Table.Cell>
                    <Table.Cell className="text-end tabular-nums">
                      {formatNumber(measure.read(group))}
                    </Table.Cell>
                  </Table.Row>
                );
              })}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      {groups.length < MOST_GROUPS ? null : (
        <p className="text-sm text-muted">Only the {MOST_GROUPS} largest are shown.</p>
      )}
    </>
  );
}

type Bar = {
  label: string;
  value: number;
};

/**
 * Returns one bar for each day or month from the first item to the last, with 0
 * for those without items.
 */
function buildBars({ summary, measure }: SummaryProps): Bar[] {
  const { days, months } = summary;
  const dayCount =
    (Date.parse(days[days.length - 1].start) - Date.parse(days[0].start)) / DAY_MILLISECONDS;
  const isByMonth = dayCount >= MOST_DAY_BARS;
  const periods = isByMonth ? months : days;
  const values = new Map(periods.map((period) => [period.start, measure.read(period)]));
  const lastDate = new Date(periods[periods.length - 1].start);
  const date = new Date(periods[0].start);
  const bars: Bar[] = [];

  while (date <= lastDate) {
    const label = date.toLocaleDateString(undefined, {
      timeZone: "UTC",
      day: isByMonth ? undefined : "numeric",
      month: "short",
      year: "numeric",
    });
    bars.push({ label, value: values.get(date.toISOString().slice(0, 10)) ?? 0 });

    if (isByMonth) {
      date.setUTCMonth(date.getUTCMonth() + 1);
    } else {
      date.setUTCDate(date.getUTCDate() + 1);
    }
  }

  return bars;
}

function describeBars(bars: Bar[]): string {
  if (bars.length === 1) {
    return bars[0].label;
  }

  return `${bars[0].label} to ${bars[bars.length - 1].label}`;
}

/**
 * Rounds the highest value up, so that the axis and its middle have short labels.
 */
function findAxisTop(highest: number): number {
  if (highest <= 0) {
    return 2;
  }

  const power = 10 ** Math.floor(Math.log10(highest));
  const step = [2, 4, 6, 8].find((candidate) => candidate * power >= highest) ?? 10;
  return step * power;
}

function PeriodChart({ summary, measure }: SummaryProps) {
  const { unit } = measure;
  const bars = buildBars({ summary, measure });
  const axisTop = findAxisTop(Math.max(...bars.map((bar) => bar.value)));

  return (
    <figure
      className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-xs text-muted"
      aria-label={`${unit} over time`}
    >
      <div className="-my-2 flex flex-col justify-between text-end tabular-nums">
        <span>{formatNumber(axisTop)}</span>
        <span>{formatNumber(axisTop / 2)}</span>
        <span>0</span>
      </div>
      <div className="relative flex h-44 items-end justify-around gap-0.5 border-y border-separator">
        <div className="absolute inset-x-0 top-1/2 border-t border-separator" />
        {bars.map((bar) => (
          <Tooltip key={bar.label} delay={0} closeDelay={0}>
            <Tooltip.Trigger
              className="group relative flex h-full max-w-6 min-w-0 flex-1 items-end"
              aria-label={`${bar.label}: ${formatNumber(bar.value)} ${unit}`}
            >
              <div
                className="w-full rounded-t bg-accent/80 group-hover:bg-accent"
                style={{ height: `${(Math.max(bar.value, 0) / axisTop) * 100}%` }}
              />
            </Tooltip.Trigger>
            <Tooltip.Content>
              <strong>{formatNumber(bar.value)}</strong> {unit}, {bar.label}
            </Tooltip.Content>
          </Tooltip>
        ))}
      </div>
      <figcaption className="col-start-2">
        {describeBars(bars)}
      </figcaption>
    </figure>
  );
}
