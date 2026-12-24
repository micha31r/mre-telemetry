import { Tabs, Typography } from "@heroui/react";
import { AccountSettings } from "@mre/auth-web";
import { useState } from "react";

import { ProjectPage } from "./project_page";
import { ProjectsPage } from "./projects_page";
import type { Project } from "./telemetry_api";


export function App() {
  const [openProject, setOpenProject] = useState<Project | null>(null);

  let projectsScreen = <ProjectsPage onOpenProject={setOpenProject} />;

  if (openProject !== null) {
    projectsScreen = (
      <ProjectPage project={openProject} onBackToProjects={() => setOpenProject(null)} />
    );
  }

  return (
    <Tabs className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Typography type="h3">Telemetry</Typography>
        <Tabs.ListContainer>
          <Tabs.List aria-label="Sections">
            <Tabs.Tab id="projects">
              Projects
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="account">
              Account
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
      </header>
      <Tabs.Panel id="projects">{projectsScreen}</Tabs.Panel>
      <Tabs.Panel id="account">
        <AccountSettings />
      </Tabs.Panel>
    </Tabs>
  );
}
