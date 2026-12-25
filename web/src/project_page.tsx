import { Button, Tabs } from "@heroui/react";
import { PageHeader } from "@mre/auth-web";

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
    <>
      <PageHeader
        title={project.name}
        parent={
          <>
            <Button
              className="-ms-3 text-muted"
              size="sm"
              variant="ghost"
              onPress={onBackToProjects}
            >
              Projects
            </Button>
            <span aria-hidden className="-ms-2 text-muted">
              /
            </span>
          </>
        }
      >
        <EncryptionChip isEncrypted={project.encryption} />
      </PageHeader>
      <Tabs className="gap-6">
        <div>
          <Tabs.ListContainer>
            <Tabs.List aria-label="Project sections">
              <Tabs.Tab id="items">
                Items
                <Tabs.Indicator />
              </Tabs.Tab>
              <Tabs.Tab className="whitespace-nowrap" id="service_keys">
                Service keys
                <Tabs.Indicator />
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.ListContainer>
        </div>
        <Tabs.Panel className="p-0" id="items">
          <ItemsTab projectId={project.id} />
        </Tabs.Panel>
        <Tabs.Panel className="p-0" id="service_keys">
          <ServiceKeysTab projectId={project.id} />
        </Tabs.Panel>
      </Tabs>
    </>
  );
}
