import { Button, Tabs, Typography } from "@heroui/react";

import { ItemsTab } from "./items_tab";
import { EncryptionChip } from "./projects_page";
import { ServiceKeysTab } from "./service_keys_tab";
import type { Project } from "./telemetry_api";


type ProjectPageProps = {
  project: Project;
  onBackToProjects: () => void;
};

export function ProjectPage({ project, onBackToProjects }: ProjectPageProps) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button variant="tertiary" onPress={onBackToProjects}>
          Back to projects
        </Button>
      </div>
      <div className="flex items-center gap-4">
        <Typography type="h4">{project.name}</Typography>
        <EncryptionChip isEncrypted={project.encryption} />
      </div>
      <Tabs>
        <Tabs.ListContainer>
          <Tabs.List aria-label="Project sections">
            <Tabs.Tab id="items">
              Items
              <Tabs.Indicator />
            </Tabs.Tab>
            <Tabs.Tab id="service_keys">
              Service keys
              <Tabs.Indicator />
            </Tabs.Tab>
          </Tabs.List>
        </Tabs.ListContainer>
        <Tabs.Panel className="pt-4" id="items">
          <ItemsTab projectId={project.id} />
        </Tabs.Panel>
        <Tabs.Panel className="pt-4" id="service_keys">
          <ServiceKeysTab projectId={project.id} />
        </Tabs.Panel>
      </Tabs>
    </div>
  );
}
