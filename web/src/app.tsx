import { Folder } from "@gravity-ui/icons";
import { AppShell } from "mre-core/auth";
import { DebugSettings } from "mre-core/ui";

import { ProjectsPage } from "./projects_page";


export function App() {
  return (
    <AppShell
      sections={[
        {
          id: "projects",
          label: "Projects",
          icon: <Folder />,
          content: <ProjectsPage />,
        },
      ]}
      settings={<DebugSettings description="Add items by hand." />}
    />
  );
}
