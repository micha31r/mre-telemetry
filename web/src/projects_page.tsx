import { ChevronRight, Plus, TrashBin } from "@gravity-ui/icons";
import {
  Button,
  Chip,
  Description,
  EmptyState,
  FieldError,
  Input,
  Label,
  Skeleton,
  Switch,
  Table,
  TextField,
} from "@heroui/react";
import {
  ErrorAlert,
  FormDialog,
  PageHeader,
  ParentLink,
  readField,
  useAction,
  usePageHash,
} from "mre-core/ui";
import { useEffect, useState } from "react";

import { renderLoadingRows } from "./loading_rows";
import { ProjectPage } from "./project_page";
import { createProject, deleteProject, listProjects } from "./telemetry_api";
import type { Project } from "./telemetry_api";


export function ProjectsPage() {
  const [, openId] = usePageHash().split("/");
  const [projects, setProjects] = useState<Project[] | null>(null);
  const loading = useAction();

  async function loadProjects() {
    await loading.run(async () => {
      const loadedProjects = await listProjects();
      setProjects(loadedProjects);
    });
  }

  useEffect(() => {
    loadProjects();
  }, []);

  const openProject = projects?.find((project) => project.id === openId);

  if (openProject !== undefined) {
    return <ProjectPage key={openProject.id} project={openProject} />;
  }

  if (projects === null && loading.error === null && openId !== undefined) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="" parent={<ParentLink hash="projects">Projects</ParentLink>} />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Projects">
        <NewProjectDialog onProjectCreated={loadProjects} />
      </PageHeader>
      <ErrorAlert error={loading.error} />
      {projects === null && loading.error !== null ? null : (
        <ProjectTable projects={projects} onProjectDeleted={loadProjects} />
      )}
    </div>
  );
}

type ProjectTableProps = {
  // Null while they load.
  projects: Project[] | null;
  onProjectDeleted: () => void;
};

function ProjectTable({ projects, onProjectDeleted }: ProjectTableProps) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Projects">
          <Table.Header>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>Encryption</Table.Column>
            <Table.Column>
              <span className="sr-only">Actions</span>
            </Table.Column>
          </Table.Header>
          <Table.Body
            renderEmptyState={() => (
              <EmptyState className="py-10 text-center">You have no projects yet.</EmptyState>
            )}
          >
            {projects?.map((project) => (
              <Table.Row
                key={project.id}
                className="cursor-(--cursor-interactive)"
                href={`#projects/${project.id}`}
                id={project.id}
              >
                <Table.Cell className="font-medium">{project.name}</Table.Cell>
                <Table.Cell>
                  <EncryptionChip isEncrypted={project.encryption} />
                </Table.Cell>
                <Table.Cell>
                  <div className="flex items-center justify-end gap-2">
                    <FormDialog
                      trigger={
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${project.name}`}
                        >
                          <TrashBin />
                        </Button>
                      }
                      title={`Delete ${project.name}?`}
                      description="Its items and service keys are deleted too."
                      submitLabel="Delete"
                      submitVariant="danger"
                      onSubmit={async () => {
                        await deleteProject(project.id);
                        onProjectDeleted();
                      }}
                    />
                    <ChevronRight className="text-muted" />
                  </div>
                </Table.Cell>
              </Table.Row>
            )) ?? renderLoadingRows(3)}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}

export function EncryptionChip({ isEncrypted }: { isEncrypted: boolean }) {
  if (isEncrypted) {
    return <Chip color="success">Encrypted</Chip>;
  }

  return <Chip className="whitespace-nowrap">Not encrypted</Chip>;
}

function NewProjectDialog({ onProjectCreated }: { onProjectCreated: () => void }) {
  async function create(fields: FormData) {
    const name = readField(fields, "name");
    const encryption = readField(fields, "encryption") === "on";
    await createProject(name, encryption);
    onProjectCreated();
  }

  return (
    <FormDialog
      trigger={
        <Button size="sm">
          <Plus />
          New project
        </Button>
      }
      title="New project"
      submitLabel="Create project"
      onSubmit={create}
    >
      <TextField isRequired name="name" variant="secondary">
        <Label>Name</Label>
        <Input />
        <FieldError />
      </TextField>
      <Switch defaultSelected name="encryption" value="on">
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          Encryption
        </Switch.Content>
        <Description className="text-pretty">
          Encrypts the details of every item. You cannot change this later.
        </Description>
      </Switch>
    </FormDialog>
  );
}
