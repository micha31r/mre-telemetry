import { ChevronDown } from "@gravity-ui/icons";
import { HomeWindow } from "@mre/auth-web";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { SCENES } from "./home_demo_scenes";
import type { Scene, View } from "./home_demo_scenes";


export type Pointer = {
  // The name of the target under the cursor.
  target: string | null;
  isPressing: boolean;
};

type DashboardProps = {
  scene: Scene;
  view: View;
  isMenuOpen: boolean;
  arrivedCount: number;
  pointer: Pointer;
};

/**
 * A picture of a dashboard. Only the cursor of the demo presses its buttons.
 */
export function Dashboard({ scene, view, isMenuOpen, arrivedCount, pointer }: DashboardProps) {
  // Numbers of new items, the latest one first.
  const arrivedNumbers = Array.from({ length: arrivedCount }, (_, index) => arrivedCount - 1 - index);

  function addArrived(group?: number): number {
    return arrivedNumbers
      .filter((number) => group === undefined || findGroup(scene, view, number) === group)
      .reduce((total, number) => total + (view.measure === 0 ? findItem(scene, number).value : 1), 0);
  }

  return (
    <HomeWindow className="h-[30rem]" title="Telemetry">
      <div className="flex gap-1 px-3 pt-3 sm:px-4">
        {SCENES.map(({ id, project }) => (
          <Target
            key={id}
            className={`rounded-lg px-2.5 py-1.5 ${id === scene.id ? "bg-default" : "text-muted"}`}
            name={id}
            pointer={pointer}
          >
            {project}
          </Target>
        ))}
      </div>
      <div className="flex min-h-0 grow flex-col gap-6 p-5 sm:p-6">
        <div className="flex items-start justify-between">
          <div className="relative">
            <Target
              className="-mx-2 -mt-1 flex w-fit items-center gap-1 rounded-lg px-2 py-1 text-muted"
              name="measure"
              pointer={pointer}
            >
              {scene.measures[view.measure]}
              <ChevronDown className="size-3.5" />
            </Target>
            <MeasureMenu scene={scene} view={view} isOpen={isMenuOpen} pointer={pointer} />
            <p className="text-3xl font-semibold tracking-tight">
              <Count key={scene.id} value={view.total + addArrived()} />
            </p>
          </div>
          <div className="flex rounded-lg bg-default p-0.5">
            {([7, 30] as const).map((days) => (
              <Target
                key={days}
                className={`rounded-md px-2.5 py-1 ${days === view.shownDays ? "bg-segment shadow-sm" : "text-muted"}`}
                name={`${days} days`}
                pointer={pointer}
              >
                {days} days
              </Target>
            ))}
          </div>
        </div>
        <DayBars view={view} arrivedCount={arrivedCount} />
        <div className="grid gap-8 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-muted">By {scene.groupBy}</p>
            <div className="flex flex-col gap-1">
              {scene.groups.map((name, index) => (
                <Target
                  key={name}
                  className={`relative flex h-7 items-center justify-between rounded-md px-2 ${view.filter === undefined || view.filter === index ? "" : "opacity-40"}`}
                  name={name}
                  pointer={pointer}
                >
                  <span
                    className={`absolute inset-y-0 left-0 rounded-md transition-[width,background-color] duration-500 ${view.filter === index ? "bg-accent/30" : "bg-default"}`}
                    style={{
                      width: `${Math.max((view.values[index] / view.values[0]) * 100, 3)}%`,
                    }}
                  />
                  <span className="relative">{name}</span>
                  <span className="relative">
                    <Count value={view.values[index] + addArrived(index)} />
                  </span>
                </Target>
              ))}
            </div>
          </div>
          <LatestItems scene={scene} view={view} arrivedCount={arrivedCount} />
        </div>
      </div>
    </HomeWindow>
  );
}

function findItem(scene: Scene, number: number) {
  return scene.newItems.at(number % scene.newItems.length)!;
}

function findGroup(scene: Scene, view: View, number: number): number {
  return view.filter ?? findItem(scene, number).group;
}

type TargetProps = {
  name: string;
  pointer: Pointer;
  className: string;
  children: ReactNode;
};

/**
 * Something the cursor can press. It finds it by its name.
 */
function Target({ name, pointer, className, children }: TargetProps) {
  const isUnderPointer = pointer.target === name;

  return (
    <div
      className={`transition duration-150 ${className} ${isUnderPointer ? "bg-default-hover" : ""} ${isUnderPointer && pointer.isPressing ? "scale-[0.96]" : ""}`}
      data-target={name}
    >
      {children}
    </div>
  );
}

type MeasureMenuProps = {
  scene: Scene;
  view: View;
  isOpen: boolean;
  pointer: Pointer;
};

function MeasureMenu({ scene, view, isOpen, pointer }: MeasureMenuProps) {
  return (
    <div
      className={`absolute top-7 -left-2 z-10 flex w-36 origin-top-left flex-col gap-0.5 rounded-xl bg-overlay p-1 shadow-xl ring-1 ring-border transition duration-150 ${isOpen ? "" : "scale-95 opacity-0"}`}
    >
      {scene.measures.map((measure, index) => (
        <Target
          key={measure}
          className={`rounded-lg px-2.5 py-1.5 ${index === view.measure ? "bg-default" : ""}`}
          name={measure}
          pointer={pointer}
        >
          {measure}
        </Target>
      ))}
    </div>
  );
}

type DayBarsProps = {
  view: View;
  arrivedCount: number;
};

function DayBars({ view, arrivedCount }: DayBarsProps) {
  const { days, shownDays } = view;

  return (
    <div
      aria-hidden
      className="flex min-h-0 grow justify-end overflow-hidden border-b border-separator"
    >
      <div
        className="flex shrink-0 items-end transition-[width] duration-700"
        style={{ width: `${(days.length / shownDays) * 100}%` }}
      >
        {days.map((height, index) => {
          const isToday = index === days.length - 1;

          return (
            <div
              key={index}
              className={`mx-0.5 grow rounded-t transition-[height] duration-500 ${isToday ? "bg-accent" : "bg-accent/30"}`}
              style={{ height: `${isToday ? Math.min(height + arrivedCount * 5, 100) : height}%` }}
            />
          );
        })}
      </div>
    </div>
  );
}

const SHOWN_ITEMS = 4;

type LatestItemsProps = {
  scene: Scene;
  view: View;
  arrivedCount: number;
};

function LatestItems({ scene, view, arrivedCount }: LatestItemsProps) {
  // The items before the first new one are the last ones of the list.
  const shownNumbers = Array.from({ length: SHOWN_ITEMS }, (_, index) => arrivedCount - 1 - index);

  return (
    <div className="max-sm:hidden">
      <p className="mb-2 text-muted">Latest</p>
      <ul className="flex flex-col gap-1">
        {shownNumbers.map((number) => (
          <li key={number} className="home-appear flex h-7 items-center justify-between gap-3">
            <span className="truncate">{scene.itemName}</span>
            <span className="text-muted">{scene.groups[findGroup(scene, view, number)]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const COUNT_MILLISECONDS = 500;

/**
 * A number that runs to its next value.
 */
function Count({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);

  useEffect(() => {
    const from = latest.current;
    const startedAt = performance.now();

    function run() {
      const progress = Math.min((performance.now() - startedAt) / COUNT_MILLISECONDS, 1);
      latest.current = Math.round(value + (from - value) * (1 - progress) ** 3);
      setShown(latest.current);

      if (progress < 1) {
        frame = requestAnimationFrame(run);
      }
    }

    let frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className="tabular-nums">{shown.toLocaleString()}</span>;
}
