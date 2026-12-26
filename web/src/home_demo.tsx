import { HomeDemoFrame } from "@mre/auth-web";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Dashboard } from "./home_demo_dashboard";
import { SCENES } from "./home_demo_scenes";


type Step = {
  // An index in SCENES.
  scene: number;

  // The name of the target that is clicked to get here.
  click: string;
  isMenuOpen?: boolean;
  isAfter?: boolean;

  // How long the result stays before the cursor leaves for the next step.
  milliseconds: number;
};

const STEPS: Step[] = [
  { scene: 0, click: "visits", milliseconds: 1400 },
  { scene: 0, click: "/pricing", isAfter: true, milliseconds: 2400 },
  { scene: 1, click: "sales", milliseconds: 1200 },
  { scene: 1, click: "measure", isMenuOpen: true, milliseconds: 350 },
  { scene: 1, click: "Orders", isAfter: true, milliseconds: 2400 },
  { scene: 2, click: "usage", milliseconds: 1200 },
  { scene: 2, click: "7 days", isAfter: true, milliseconds: 2400 },
];

type Phase = "resting" | "moving" | "hovering" | "pressing";

const HOVER_MILLISECONDS = 180;
const PRESS_MILLISECONDS = 140;
const ITEM_MILLISECONDS = 1300;

type CursorPlace = {
  x: number;
  y: number;
  milliseconds: number;
};

/**
 * Plays someone clicking through a dashboard while new items arrive.
 */
export function HomeDemo() {
  const [isStill] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [isPlaying, setIsPlaying] = useState(!isStill);
  const [stepIndex, setStepIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("resting");
  const [place, setPlace] = useState<CursorPlace | null>(null);
  const [arrivedCount, setArrivedCount] = useState(0);
  const stage = useRef<HTMLDivElement>(null);

  const step = STEPS[stepIndex];
  const nextStep = STEPS[(stepIndex + 1) % STEPS.length];
  const scene = SCENES[step.scene];

  useLayoutEffect(() => {
    setPlace({ ...findPlace(stage.current!, null), milliseconds: 0 });
  }, []);

  useEffect(() => {
    if (!isPlaying || !place) {
      return;
    }

    const timer = setTimeout(
      () => {
        switch (phase) {
          case "resting": {
            const { x, y } = findPlace(stage.current!, nextStep.click);
            const distance = Math.hypot(x - place.x, y - place.y);
            setPlace({ x, y, milliseconds: Math.min(400 + distance, 950) });
            setPhase("moving");
            break;
          }
          case "moving":
            setPhase("hovering");
            break;
          case "hovering":
            setPhase("pressing");
            break;
          case "pressing":
            showStep((stepIndex + 1) % STEPS.length);
        }
      },
      {
        resting: step.milliseconds,
        moving: place.milliseconds,
        hovering: HOVER_MILLISECONDS,
        pressing: PRESS_MILLISECONDS,
      }[phase],
    );

    return () => clearTimeout(timer);
  }, [isPlaying, phase, place, stepIndex]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    const timer = setInterval(() => setArrivedCount((count) => count + 1), ITEM_MILLISECONDS);
    return () => clearInterval(timer);
  }, [isPlaying, scene]);

  function showStep(index: number) {
    setStepIndex(index);
    setPhase("resting");

    if (STEPS[index].scene !== step.scene) {
      setArrivedCount(0);
    }
  }

  const isOnTarget = phase === "hovering" || phase === "pressing";

  return (
    <HomeDemoFrame
      scenes={SCENES}
      openId={scene.id}
      onOpen={(id) => showStep(STEPS.findIndex(({ scene: index }) => SCENES[index].id === id))}
      isPlaying={isPlaying}
      onTogglePlaying={() => setIsPlaying(!isPlaying)}
    >
      <div ref={stage} className="relative w-full">
        <Dashboard
          scene={scene}
          view={step.isAfter ? scene.after : scene.before}
          isMenuOpen={step.isMenuOpen ?? false}
          arrivedCount={arrivedCount}
          pointer={{
            target: isPlaying && isOnTarget ? nextStep.click : null,
            isPressing: phase === "pressing",
          }}
        />
        {place ? (
          <Cursor place={place} isPressing={phase === "pressing"} isShown={isPlaying} />
        ) : null}
      </div>
    </HomeDemoFrame>
  );
}

/**
 * Finds where the cursor goes on a target, clear of its text. Without a target it is an
 * empty spot of the window.
 */
function findPlace(stage: HTMLElement, target: string | null) {
  const stageBox = stage.getBoundingClientRect();

  if (!target) {
    return { x: stageBox.width * 0.62, y: stageBox.height * 0.3 };
  }

  const box = stage.querySelector(`[data-target="${target}"]`)!.getBoundingClientRect();

  return {
    x: box.left - stageBox.left + box.width * 0.72,
    y: box.top - stageBox.top + box.height * 0.6,
  };
}

type CursorProps = {
  place: CursorPlace;
  isPressing: boolean;
  isShown: boolean;
};

/**
 * Moves sideways and down with different easings, which bends its path.
 */
function Cursor({ place, isPressing, isShown }: CursorProps) {
  const duration = `${place.milliseconds}ms`;

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute top-0 left-0 z-20 transition-[translate,opacity] ease-[cubic-bezier(0.45,0,0.1,1)] ${isShown ? "" : "opacity-0"}`}
      style={{ translate: `${place.x}px 0`, transitionDuration: duration }}
    >
      <div
        className="transition-[translate] ease-[cubic-bezier(0.3,0,0.3,1)]"
        style={{ translate: `0 ${place.y}px`, transitionDuration: duration }}
      >
        <span
          className={`absolute -top-4 -left-4 size-8 rounded-full bg-accent/40 ${isPressing ? "scale-50" : "scale-125 opacity-0 transition duration-400"}`}
        />
        <svg
          className={`absolute -top-[5px] -left-2 size-8 origin-top-left drop-shadow-md transition-transform duration-100 ${isPressing ? "scale-[0.85]" : ""}`}
          viewBox="0 0 24 24"
        >
          <path
            d="M6 4v15.2l3.7-3.5 2.4 5.6 2.7-1.1-2.4-5.6h5.1z"
            fill="black"
            stroke="white"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </svg>
      </div>
    </div>
  );
}
