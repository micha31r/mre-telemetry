import {
  Button,
  Card,
  Chip,
  Description,
  FieldError,
  Input,
  Label,
  Spinner,
  Switch,
  Table,
  TextField,
} from "@heroui/react";
import { ErrorAlert, SubmitForm, readField, useAction } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { ConfirmDeleteButton } from "./confirm_delete_button";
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
      <Card>
        <Card.Header>
          <Card.Title>Projects</Card.Title>
          <Card.Description>Each project keeps its own items and service keys.</Card.Description>
        </Card.Header>
        <Card.Content className="flex flex-col gap-4">
          <ErrorAlert error={loading.error} />
          {projects === null && loading.isPending ? <Spinner /> : null}
          {projects === null ? null : (
            <ProjectTable
              projects={projects}
              onOpenProject={onOpenProject}
              onProjectDeleted={loadProjects}
            />
          )}
        </Card.Content>
      </Card>
      <CreateProjectCard onProjectCreated={loadProjects} />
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
            <Table.Column>Actions</Table.Column>
          </Table.Header>
          <Table.Body renderEmptyState={() => "You have no projects yet."}>
            {projects.map((project) => (
              <Table.Row key={project.id} id={project.id}>
                <Table.Cell>{project.name}</Table.Cell>
                <Table.Cell>
                  <EncryptionChip isEncrypted={project.encryption} />
                </Table.Cell>
                <Table.Cell>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onPress={() => onOpenProject(project)}>
                      Open
                    </Button>
                    <ConfirmDeleteButton
                      buttonLabel="Delete"
                      heading={`Delete ${project.name}?`}
                      onConfirm={async () => {
                        await deleteProject(project.id);
                        onProjectDeleted();
                      }}
                    >
                      <p>This also deletes all of the project's items and service keys.</p>
                    </ConfirmDeleteButton>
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

type CreateProjectCardProps = {
  onProjectCreated: () => void;
};

function CreateProjectCard({ onProjectCreated }: CreateProjectCardProps) {
  async function create(fields: FormData) {
    const name = readField(fields, "name");
    const encryption = readField(fields, "encryption") === "on";
    await createProject(name, encryption);
    onProjectCreated();
  }

  return (
    <Card>
      <Card.Header>
        <Card.Title>New project</Card.Title>
      </Card.Header>
      <Card.Content>
        <SubmitForm submitLabel="Create project" onSubmit={create}>
          <TextField isRequired name="name">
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
        </SubmitForm>
      </Card.Content>
    </Card>
  );
}
