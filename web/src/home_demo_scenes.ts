export type View = {
  // An index in the scene's measures.
  measure: number;
  total: number;

  // The value of each group.
  values: number[];

  // The group that is picked, as an index in the scene's groups.
  filter?: number;

  // How high the bar of each day is, in percent. The last one is today.
  days: number[];
  shownDays: 7 | 30;
};

type NewItem = {
  // An index in the scene's groups.
  group: number;
  value: number;
};

export type Scene = {
  id: string;
  label: string;
  project: string;
  measures: [string, string];
  itemName: string;
  groupBy: string;
  groups: string[];
  newItems: NewItem[];

  // What the project opens with, and what it shows after the clicks in it.
  before: View;
  after: View;
};

const VISIT_DAYS = [
  34, 38, 41, 36, 30, 22, 25, 39, 44, 47, 42, 35, 26, 28, 45, 52, 61, 88, 74, 48, 41, 57, 62, 66,
  60, 52, 38, 40, 63, 28,
];

const PRICING_DAYS = [
  12, 15, 13, 18, 11, 9, 10, 16, 21, 19, 24, 17, 12, 14, 26, 38, 57, 92, 81, 63, 44, 40, 46, 39, 35,
  31, 22, 25, 36, 18,
];

const DOLLAR_DAYS = [
  18, 26, 21, 33, 40, 52, 47, 22, 28, 31, 36, 44, 58, 55, 27, 30, 38, 35, 49, 66, 61, 32, 41, 39,
  46, 57, 79, 70, 43, 20,
];

const ORDER_DAYS = [
  30, 34, 29, 38, 47, 68, 63, 33, 31, 40, 42, 51, 74, 70, 36, 39, 37, 45, 53, 80, 76, 41, 44, 50,
  48, 62, 90, 85, 46, 26,
];

const MINUTE_DAYS = [
  12, 14, 13, 18, 21, 17, 19, 24, 28, 26, 31, 35, 29, 33, 38, 42, 40, 47, 51, 45, 49, 56, 60, 58,
  65, 71, 63, 68, 76, 32,
];

export const SCENES: Scene[] = [
  {
    id: "visits",
    label: "Visits",
    project: "Website",
    measures: ["Visitors", "Views"],
    itemName: "page.viewed",
    groupBy: "path",
    groups: ["/", "/pricing", "/docs", "/blog"],
    newItems: [
      { group: 1, value: 1 },
      { group: 0, value: 1 },
      { group: 2, value: 1 },
      { group: 0, value: 1 },
      { group: 3, value: 1 },
      { group: 0, value: 1 },
      { group: 1, value: 1 },
    ],
    before: {
      measure: 0,
      total: 1893,
      values: [1204, 642, 418, 217],
      days: VISIT_DAYS,
      shownDays: 30,
    },
    after: {
      measure: 0,
      total: 642,
      values: [1204, 642, 418, 217],
      filter: 1,
      days: PRICING_DAYS,
      shownDays: 30,
    },
  },
  {
    id: "sales",
    label: "Sales",
    project: "Shop",
    measures: ["Dollars", "Orders"],
    itemName: "order.paid",
    groupBy: "country",
    groups: ["Australia", "Japan", "Germany", "Canada"],
    newItems: [
      { group: 0, value: 49 },
      { group: 1, value: 120 },
      { group: 0, value: 35 },
      { group: 3, value: 64 },
      { group: 2, value: 49 },
      { group: 1, value: 88 },
      { group: 0, value: 120 },
    ],
    before: {
      measure: 0,
      total: 18204,
      values: [8240, 5115, 3012, 1837],
      days: DOLLAR_DAYS,
      shownDays: 30,
    },
    after: {
      measure: 1,
      total: 287,
      values: [131, 74, 52, 30],
      days: ORDER_DAYS,
      shownDays: 30,
    },
  },
  {
    id: "usage",
    label: "Usage",
    project: "Dictation",
    measures: ["Minutes", "Recordings"],
    itemName: "recording.finished",
    groupBy: "device",
    groups: ["Mac", "iPhone", "Browser", "iPad"],
    newItems: [
      { group: 0, value: 3 },
      { group: 1, value: 1 },
      { group: 0, value: 12 },
      { group: 2, value: 4 },
      { group: 0, value: 2 },
      { group: 3, value: 6 },
      { group: 1, value: 1 },
    ],
    before: {
      measure: 0,
      total: 12542,
      values: [7310, 3204, 1886, 142],
      days: MINUTE_DAYS,
      shownDays: 30,
    },
    after: {
      measure: 0,
      total: 4327,
      values: [2418, 1206, 652, 51],
      days: MINUTE_DAYS,
      shownDays: 7,
    },
  },
];
