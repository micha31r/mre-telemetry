import { Folder } from "@gravity-ui/icons";
import { AppShell, DebugSettings } from "@mre/auth-web";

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
