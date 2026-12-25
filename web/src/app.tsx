import { Folder } from "@gravity-ui/icons";
import { AppShell } from "@mre/auth-web";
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
    <AppShell
      sections={[
        {
          id: "projects",
          label: "Projects",
          icon: <Folder />,
          content: projectsScreen,
          isWide: openProject !== null,
        },
      ]}
    />
  );
}
