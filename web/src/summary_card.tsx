import { Card, Label, ListBox, Select, Spinner, Table, Tooltip } from "@heroui/react";
import { ErrorAlert } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { summariseItems } from "./telemetry_api";
import type { ItemFilters, Summary, SummaryDay } from "./telemetry_api";


// With more days than this, each bar of the chart is a month.
const MOST_DAY_BARS = 92;

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const MOST_GROUPS = 100;

// Holds the choices that the numbers were loaded with, because the selects can
// already show newer ones.
type ShownSummary = Summary & {
  groupBy: string | null;
  sumTag: string | null;
};

type SummaryCardProps = {
  projectId: string;
  filters: ItemFilters;
};

export function SummaryCard({ projectId, filters }: SummaryCardProps) {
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
        const loadedSummary = await summariseItems(projectId, filters, groupBy, sumTag);

        if (isLatestRequest) {
          setSummary({ ...loadedSummary, groupBy, sumTag });
        }
      } catch (error) {
        if (isLatestRequest) {
          setSummary(null);
          setLoadError(error);
        }
      }
    }

    loadSummary();

    return () => {
      isLatestRequest = false;
    };
  }, [projectId, filters, groupBy, sumTag]);

  const tags = summary?.tags ?? [];
  const numberTags = tags.filter((tag) => tag.has_numbers);

  return (
    <Card>
      <Card.Header>
        <Card.Title>Summary</Card.Title>
        <Card.Description>Every item that matches the filters. Days are in UTC.</Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-4">
          <TagSelect
            label="Group by"
            noTagLabel="Item name"
            tagNames={tags.map((tag) => tag.name)}
            selectedTag={groupBy}
            onSelect={setGroupBy}
          />
          <TagSelect
            label="Add up"
            noTagLabel="Nothing, count the items"
            tagNames={numberTags.map((tag) => tag.name)}
            selectedTag={sumTag}
            onSelect={setSumTag}
          />
        </div>
        <ErrorAlert error={loadError} />
        {summary === null && loadError === null ? <Spinner /> : null}
        {summary === null ? null : <SummaryNumbers summary={summary} />}
      </Card.Content>
    </Card>
  );
}

type TagSelectProps = {
  label: string;
  noTagLabel: string;
  tagNames: string[];
  selectedTag: string | null;
  onSelect: (tagName: string | null) => void;
};

function TagSelect({ label, noTagLabel, tagNames, selectedTag, onSelect }: TagSelectProps) {
  // Keeps the choice when the newest search has no item with the tag.
  const shownTagNames = [...tagNames];

  if (selectedTag !== null && !tagNames.includes(selectedTag)) {
    shownTagNames.push(selectedTag);
  }

  // A tag can have any name, so the prefix keeps it apart from "none".
  return (
    <Select
      className="w-60"
      value={selectedTag === null ? "none" : `tag:${selectedTag}`}
      onChange={(key) => onSelect(key === "none" ? null : String(key).slice("tag:".length))}
    >
      <Label>{label}</Label>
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
            <ListBox.Item key={tagName} id={`tag:${tagName}`} textValue={tagName}>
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

function SummaryNumbers({ summary }: { summary: ShownSummary }) {
  const { days, groups, groupBy, sumTag } = summary;

  if (days.length === 0) {
    return <p>No items match.</p>;
  }

  const itemCount = days.reduce((total, day) => total + day.count, 0);
  const sum = days.reduce((total, day) => total + day.sum, 0);

  return (
    <>
      <div>
        <p className="text-4xl font-semibold">{formatNumber(sumTag === null ? itemCount : sum)}</p>
        <p className="text-muted">
          {sumTag === null ? "items" : `${sumTag}, from ${formatNumber(itemCount)} items`}
        </p>
      </div>
      <DayChart days={days} sumTag={sumTag} />
      <Table>
        <Table.ScrollContainer>
          <Table.Content aria-label="Groups">
            <Table.Header>
              <Table.Column isRowHeader>{groupBy ?? "Item name"}</Table.Column>
              <Table.Column>Items</Table.Column>
              {sumTag === null ? null : <Table.Column>{sumTag}</Table.Column>}
            </Table.Header>
            <Table.Body>
              {groups.map((group, index) => (
                <Table.Row key={index} id={index}>
                  <Table.Cell>{group.value ?? "Without this tag"}</Table.Cell>
                  <Table.Cell className="tabular-nums">{formatNumber(group.count)}</Table.Cell>
                  {sumTag === null ? null : (
                    <Table.Cell className="tabular-nums">{formatNumber(group.sum)}</Table.Cell>
                  )}
                </Table.Row>
              ))}
            </Table.Body>
          </Table.Content>
        </Table.ScrollContainer>
      </Table>
      {groups.length < MOST_GROUPS ? null : <p>Only the {MOST_GROUPS} largest are shown.</p>}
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
function buildBars(days: SummaryDay[], sumTag: string | null): Bar[] {
  const firstTime = Date.parse(days[0].day);
  const lastTime = Date.parse(days[days.length - 1].day);
  const isByMonth = (lastTime - firstTime) / DAY_MILLISECONDS >= MOST_DAY_BARS;
  const values = new Map(days.map((day) => [day.day, sumTag === null ? day.count : day.sum]));
  const bars = new Map<string, number>();

  for (let time = firstTime; time <= lastTime; time += DAY_MILLISECONDS) {
    const date = new Date(time);
    const label = date.toLocaleDateString(undefined, {
      timeZone: "UTC",
      day: isByMonth ? undefined : "numeric",
      month: "short",
      year: "numeric",
    });
    const value = values.get(date.toISOString().slice(0, 10)) ?? 0;
    bars.set(label, (bars.get(label) ?? 0) + value);
  }

  return Array.from(bars, ([label, value]) => ({ label, value }));
}

function DayChart({ days, sumTag }: { days: SummaryDay[]; sumTag: string | null }) {
  const bars = buildBars(days, sumTag);
  const highest = Math.max(...bars.map((bar) => bar.value));
  const unit = sumTag ?? "items";

  return (
    <figure className="w-full" aria-label={`${unit} over time`}>
      <div className="border-t border-separator text-sm text-muted">{formatNumber(highest)}</div>
      <div className="flex h-36 items-end gap-0.5 border-b border-separator">
        {bars.map((bar) => (
          <Tooltip key={bar.label} delay={0} closeDelay={0}>
            <Tooltip.Trigger
              className="flex h-full max-w-6 min-w-0 flex-1 items-end"
              aria-label={`${bar.label}: ${formatNumber(bar.value)} ${unit}`}
            >
              <div
                className="w-full rounded-t bg-accent"
                style={{ height: `${highest > 0 ? (Math.max(bar.value, 0) / highest) * 100 : 0}%` }}
              />
            </Tooltip.Trigger>
            <Tooltip.Content>
              <strong>{formatNumber(bar.value)}</strong> {unit}, {bar.label}
            </Tooltip.Content>
          </Tooltip>
        ))}
      </div>
      <figcaption
        className="flex min-w-60 justify-between text-sm text-muted"
        style={{ maxWidth: `${bars.length * 1.625}rem` }}
      >
        <span>{bars[0].label}</span>
        {bars.length === 1 ? null : <span>{bars[bars.length - 1].label}</span>}
      </figcaption>
    </figure>
  );
}
