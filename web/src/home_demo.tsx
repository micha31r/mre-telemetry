import { HomeDemoFrame, HomeWindow } from "@mre/auth-web";
import { useEffect, useState } from "react";


type NewItem = {
  // An index in the scene's groups.
  group: number;
  value: number;
};

type Scene = {
  id: string;
  label: string;
  project: string;
  measure: string;
  total: number;
  itemName: string;
  groupBy: string;
  groups: { name: string; value: number }[];

  // How high the bar of each day is, in percent. The last one is today.
  days: number[];
  newItems: NewItem[];
};

const SCENES: Scene[] = [
  {
    id: "visits",
    label: "Visits",
    project: "Website",
    measure: "Visitors",
    total: 1893,
    itemName: "page.viewed",
    groupBy: "path",
    groups: [
      { name: "/", value: 1204 },
      { name: "/pricing", value: 642 },
      { name: "/docs", value: 418 },
      { name: "/blog", value: 217 },
    ],
    days: [
      34, 38, 41, 36, 30, 22, 25, 39, 44, 47, 42, 35, 26, 28, 45, 52, 61, 88, 74, 48, 41, 57, 62,
      66, 60, 52, 38, 40, 63, 28,
    ],
    newItems: [
      { group: 1, value: 1 },
      { group: 0, value: 1 },
      { group: 2, value: 1 },
      { group: 0, value: 1 },
      { group: 3, value: 1 },
      { group: 0, value: 1 },
      { group: 1, value: 1 },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    project: "Shop",
    measure: "Dollars",
    total: 18204,
    itemName: "order.paid",
    groupBy: "country",
    groups: [
      { name: "Australia", value: 8240 },
      { name: "Japan", value: 5115 },
      { name: "Germany", value: 3012 },
      { name: "Canada", value: 1837 },
    ],
    days: [
      18, 26, 21, 33, 40, 52, 47, 22, 28, 31, 36, 44, 58, 55, 27, 30, 38, 35, 49, 66, 61, 32, 41,
      39, 46, 57, 79, 70, 43, 20,
    ],
    newItems: [
      { group: 0, value: 49 },
      { group: 1, value: 120 },
      { group: 0, value: 35 },
      { group: 3, value: 64 },
      { group: 2, value: 49 },
      { group: 1, value: 88 },
      { group: 0, value: 120 },
    ],
  },
  {
    id: "usage",
    label: "Usage",
    project: "Dictation app",
    measure: "Minutes",
    total: 12542,
    itemName: "recording.finished",
    groupBy: "device",
    groups: [
      { name: "Mac", value: 7310 },
      { name: "iPhone", value: 3204 },
      { name: "Browser", value: 1886 },
      { name: "iPad", value: 142 },
    ],
    days: [
      12, 14, 13, 18, 21, 17, 19, 24, 28, 26, 31, 35, 29, 33, 38, 42, 40, 47, 51, 45, 49, 56, 60,
      58, 65, 71, 63, 68, 76, 32,
    ],
    newItems: [
      { group: 0, value: 3 },
      { group: 1, value: 1 },
      { group: 0, value: 12 },
      { group: 2, value: 4 },
      { group: 0, value: 2 },
      { group: 3, value: 6 },
      { group: 1, value: 1 },
    ],
  },
];

const ITEM_MILLISECONDS = 1300;

const SHOWN_ITEMS = 4;

/**
 * Plays items as they arrive, and the numbers they change.
 */
export function HomeDemo() {
  const [isStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [isPlaying, setIsPlaying] = useState(!isStill);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [arrivedCount, setArrivedCount] = useState(0);
  const scene = SCENES[sceneIndex];

  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    const timer = setTimeout(() => {
      if (arrivedCount < scene.newItems.length) {
        setArrivedCount(arrivedCount + 1);
      } else {
        setSceneIndex((sceneIndex + 1) % SCENES.length);
        setArrivedCount(0);
      }
    }, ITEM_MILLISECONDS);

    return () => clearTimeout(timer);
  }, [isPlaying, scene, sceneIndex, arrivedCount]);

  function showScene(id: string) {
    setSceneIndex(SCENES.findIndex((other) => other.id === id));
    setArrivedCount(0);
  }

  return (
    <HomeDemoFrame
      scenes={SCENES.map((shownScene) => ({
        id: shownScene.id,
        label: shownScene.label,
        content: <Dashboard scene={shownScene} arrivedCount={arrivedCount} />,
      }))}
      openId={scene.id}
      onOpen={showScene}
      isPlaying={isPlaying}
      onTogglePlaying={() => setIsPlaying(!isPlaying)}
    />
  );
}

function addUp(items: NewItem[]): number {
  return items.reduce((total, item) => total + item.value, 0);
}

type DashboardProps = {
  scene: Scene;
  arrivedCount: number;
};

function Dashboard({ scene, arrivedCount }: DashboardProps) {
  const arrivedItems = scene.newItems.slice(0, arrivedCount);

  return (
    <HomeWindow className="h-[26.5rem]" title={scene.project}>
      <div className="flex min-h-0 grow flex-col gap-6 p-5 sm:p-6">
        <div>
          <p className="text-muted">{scene.measure}</p>
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {(scene.total + addUp(arrivedItems)).toLocaleString()}
          </p>
        </div>
        <DayBars days={scene.days} arrivedCount={arrivedCount} />
        <div className="grid gap-8 sm:grid-cols-2">
          <Groups scene={scene} arrivedItems={arrivedItems} />
          <LatestItems scene={scene} arrivedCount={arrivedCount} />
        </div>
      </div>
    </HomeWindow>
  );
}

type DayBarsProps = {
  days: number[];
  arrivedCount: number;
};

function DayBars({ days, arrivedCount }: DayBarsProps) {
  return (
    <div aria-hidden className="flex min-h-0 grow items-end gap-1 border-b border-separator">
      {days.map((height, index) => {
        const isToday = index === days.length - 1;

        return (
          <div
            key={index}
            className={`grow rounded-t transition-[height] duration-500 ${isToday ? "bg-accent" : "bg-accent/30"}`}
            style={{ height: `${isToday ? height + arrivedCount * 5 : height}%` }}
          />
        );
      })}
    </div>
  );
}

type GroupsProps = {
  scene: Scene;
  arrivedItems: NewItem[];
};

function Groups({ scene, arrivedItems }: GroupsProps) {
  const largest = scene.groups[0].value;

  return (
    <div className="max-sm:hidden">
      <p className="mb-2 text-muted">By {scene.groupBy}</p>
      <ul className="flex flex-col gap-1">
        {scene.groups.map(({ name, value }, index) => (
          <li key={name} className="relative flex h-7 items-center justify-between px-2">
            <span
              className="absolute inset-y-0 left-0 rounded-md bg-default"
              style={{ width: `${Math.max((value / largest) * 100, 3)}%` }}
            />
            <span className="relative">{name}</span>
            <span className="relative tabular-nums">
              {(
                value + addUp(arrivedItems.filter((item) => item.group === index))
              ).toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LatestItems({ scene, arrivedCount }: DashboardProps) {
  const { newItems, groups, itemName } = scene;

  // The items before the first new one are the last ones of the list.
  const shownNumbers = Array.from({ length: SHOWN_ITEMS }, (_, index) => arrivedCount - 1 - index);

  return (
    <div>
      <p className="mb-2 text-muted">Latest</p>
      <ul className="flex flex-col gap-1">
        {shownNumbers.map((number) => (
          <li key={number} className="home-appear flex h-7 items-center justify-between gap-3">
            <span className="truncate">{itemName}</span>
            <span className="text-muted">
              {groups[newItems.at(number % newItems.length)!.group].name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
