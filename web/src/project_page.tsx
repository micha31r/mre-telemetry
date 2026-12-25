import { Breadcrumbs, Tabs } from "@heroui/react";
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
    <div className="flex flex-col gap-4">
      <Breadcrumbs className="min-h-9 items-center">
        <Breadcrumbs.Item onPress={onBackToProjects}>Projects</Breadcrumbs.Item>
        <Breadcrumbs.Item>{project.name}</Breadcrumbs.Item>
      </Breadcrumbs>
      <Tabs className="gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <PageHeader title={project.name} />
          <EncryptionChip isEncrypted={project.encryption} />
          <Tabs.ListContainer className="ms-auto">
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
    </div>
  );
}
