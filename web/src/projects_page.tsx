import {
  Button,
  Card,
  Chip,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  Spinner,
  Switch,
  Table,
  TextField,
} from "@heroui/react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";

import { ConfirmDeleteButton, ErrorAlert, readFormField, useAction } from "./action_helpers";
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
          {projects === null ? (
            <Spinner />
          ) : (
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
  const creation = useAction();

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = readFormField(fields, "name");
    const encryption = readFormField(fields, "encryption") === "on";

    await creation.run(async () => {
      await createProject(name, encryption);
      form.reset();
      onProjectCreated();
    });
  }

  return (
    <Card>
      <Card.Header>
        <Card.Title>New project</Card.Title>
      </Card.Header>
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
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
          <ErrorAlert error={creation.error} />
          <div>
            <Button type="submit" isPending={creation.isPending}>
              Create project
            </Button>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}
