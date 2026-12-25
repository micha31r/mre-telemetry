import { Plus, TrashBin } from "@gravity-ui/icons";
import {
  Button,
  Chip,
  Description,
  EmptyState,
  FieldError,
  Input,
  Label,
  Spinner,
  Switch,
  Table,
  TextField,
} from "@heroui/react";
import { ErrorAlert, FormDialog, PageHeader, readField, useAction } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { createProject, deleteProject, listProjects } from "./telemetry_api";
import type { Project } from "./telemetry_api";


type ProjectsPageProps = {
  onOpenProject: (project: Project) => void;
};

export function ProjectsPage({ onOpenProject }: ProjectsPageProps) {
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

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Projects"
        description="Each project keeps its own items and service keys."
      >
        <NewProjectDialog onProjectCreated={loadProjects} />
      </PageHeader>
      <ErrorAlert error={loading.error} />
      {projects === null && loading.isPending ? <Spinner className="self-center" /> : null}
      {projects === null ? null : (
        <ProjectTable
          projects={projects}
          onOpenProject={onOpenProject}
          onProjectDeleted={loadProjects}
        />
      )}
    </div>
  );
}

type ProjectTableProps = {
  projects: Project[];
  onOpenProject: (project: Project) => void;
  onProjectDeleted: () => void;
};

function ProjectTable({ projects, onOpenProject, onProjectDeleted }: ProjectTableProps) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Projects">
          <Table.Header>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>Encryption</Table.Column>
            <Table.Column className="text-end">Actions</Table.Column>
          </Table.Header>
          <Table.Body
            renderEmptyState={() => (
              <EmptyState className="py-10 text-center">You have no projects yet.</EmptyState>
            )}
          >
            {projects.map((project) => (
              <Table.Row key={project.id} id={project.id}>
                <Table.Cell className="font-medium">{project.name}</Table.Cell>
                <Table.Cell>
                  <EncryptionChip isEncrypted={project.encryption} />
                </Table.Cell>
                <Table.Cell>
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="tertiary" onPress={() => onOpenProject(project)}>
                      Open
                    </Button>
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
                      description="This also deletes all of the project's items and service keys."
                      submitLabel="Delete"
                      submitVariant="danger"
                      onSubmit={async () => {
                        await deleteProject(project.id);
                        onProjectDeleted();
                      }}
                    />
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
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

  return <Chip>Not encrypted</Chip>;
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
        <Button>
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
        <Description>
          Encrypts the details of every item. It cannot be changed after the project is
          created.
        </Description>
      </Switch>
    </FormDialog>
  );
}
