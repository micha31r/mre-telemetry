import { Button } from "@heroui/react";
import { openLogIn } from "mre-core/auth";
import { HomeFeature, HomeLayout, HomeList, TypedText } from "mre-core/ui";

import { HomeDemo } from "./home_demo";


const REQUEST = `POST /v1/items
Authorization: Bearer <key>

{
  "items": [{
    "name": "page.viewed",
    "tags": { "path": "/docs" }
  }]
}`;

const BROWSERS = [
  { name: "Safari on iPhone" },
  { name: "Googlebot", isBot: true },
  { name: "Chrome on Windows" },
  { name: "GPTBot", isBot: true },
];

const STORAGE_CHOICES = [
  { label: "With a lifespan", text: "Deleted on the day you set" },
  { label: "Without one", text: "Kept until you delete it" },
  { label: "Private details", text: "Encrypted in the database" },
];

export function HomePage() {
  return (
    <HomeLayout
      appName="Telemetry"
      repositoryUrl="https://github.com/micha31r/mre-telemetry"
      onLogIn={openLogIn}
      title={
        <>
          Send anything.
          <br />
          See everything.
        </>
      }
      description="Visits, sales, logs and measurements from all your apps, in one place."
      actions={
        <Button size="lg" onPress={openLogIn}>
          Open the dashboard
        </Button>
      }
      demo={<HomeDemo />}
      featuresTitle="One request is enough."
      features={
        <>
          <HomeFeature
            title="Works from any app."
            description="Each app gets a key that can send, but not read."
          >
            <pre className="overflow-x-auto rounded-2xl bg-neutral-900 px-5 py-4 font-mono text-sm leading-relaxed tracking-normal text-neutral-100 sm:px-7 sm:py-5 dark:bg-black/40">
              <TypedText delay={300}>{REQUEST}</TypedText>
            </pre>
          </HomeFeature>
          <HomeFeature
            title="People, not bots."
            description="Known bots are left out, and each visitor counts once."
          >
            <ul className="rounded-2xl bg-surface px-5 py-2 shadow-lg shadow-black/5 sm:px-7 sm:py-3 dark:bg-default">
              {BROWSERS.map(({ name, isBot }, index) => (
                <li
                  key={name}
                  className="home-appear flex justify-between gap-4 py-2"
                  style={{ animationDelay: `${300 + index * 500}ms` }}
                >
                  {isBot ? <s className="text-muted">{name}</s> : name}
                  <span className="text-muted">{isBot ? "Left out" : "Counted"}</span>
                </li>
              ))}
            </ul>
          </HomeFeature>
          <HomeFeature
            isWide
            title="Kept the way you choose."
            description="Decide for every project and item."
          >
            <HomeList rows={STORAGE_CHOICES} />
          </HomeFeature>
        </>
      }
      closing="Start counting."
    />
  );
}
