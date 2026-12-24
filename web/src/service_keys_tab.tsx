import {
  Button,
  Card,
  FieldError,
  Form,
  Input,
  Label,
  Modal,
  Spinner,
  Table,
  TextField,
} from "@heroui/react";
import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";

import { ConfirmDeleteButton, ErrorAlert, readFormField, useAction } from "./action_helpers";
import { deleteServiceKey, generateServiceKey, listServiceKeys } from "./telemetry_api";
import type { GeneratedServiceKey, ServiceKey } from "./telemetry_api";


export function ServiceKeysTab({ projectId }: { projectId: string }) {
  const [serviceKeys, setServiceKeys] = useState<ServiceKey[] | null>(null);
  const [generatedKey, setGeneratedKey] = useState<GeneratedServiceKey | null>(null);
  const loading = useAction();

  async function loadServiceKeys() {
    await loading.run(async () => {
      const loadedKeys = await listServiceKeys(projectId);
      setServiceKeys(loadedKeys);
    });
  }

  useEffect(() => {
    loadServiceKeys();
  }, [projectId]);

  function showGeneratedKey(newKey: GeneratedServiceKey) {
    setGeneratedKey(newKey);
    loadServiceKeys();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <Card.Header>
          <Card.Title>Service keys</Card.Title>
          <Card.Description>
            Your apps send and read this project's items with these keys.
          </Card.Description>
        </Card.Header>
        <Card.Content className="flex flex-col gap-4">
          <ErrorAlert error={loading.error} />
          {serviceKeys === null ? (
            <Spinner />
          ) : (
            <ServiceKeyTable serviceKeys={serviceKeys} onServiceKeyDeleted={loadServiceKeys} />
          )}
        </Card.Content>
      </Card>
      <GenerateServiceKeyCard projectId={projectId} onServiceKeyGenerated={showGeneratedKey} />
      <GeneratedKeyModal generatedKey={generatedKey} onClose={() => setGeneratedKey(null)} />
    </div>
  );
}

type ServiceKeyTableProps = {
  serviceKeys: ServiceKey[];
  onServiceKeyDeleted: () => void;
};

function ServiceKeyTable({ serviceKeys, onServiceKeyDeleted }: ServiceKeyTableProps) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Service keys">
          <Table.Header>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>Actions</Table.Column>
          </Table.Header>
          <Table.Body renderEmptyState={() => "This project has no service keys yet."}>
            {serviceKeys.map((serviceKey) => (
              <Table.Row key={serviceKey.id} id={serviceKey.id}>
                <Table.Cell>{serviceKey.name}</Table.Cell>
                <Table.Cell>
                  <ConfirmDeleteButton
                    buttonLabel="Delete"
                    heading={`Delete ${serviceKey.name}?`}
                    onConfirm={async () => {
                      await deleteServiceKey(serviceKey.id);
                      onServiceKeyDeleted();
                    }}
                  >
                    <p>Apps that use this key stop working until they get a new one.</p>
                  </ConfirmDeleteButton>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}

type GenerateServiceKeyCardProps = {
  projectId: string;
  onServiceKeyGenerated: (newKey: GeneratedServiceKey) => void;
};

function GenerateServiceKeyCard({ projectId, onServiceKeyGenerated }: GenerateServiceKeyCardProps) {
  const generation = useAction();

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const name = readFormField(fields, "name");

    await generation.run(async () => {
      const newKey = await generateServiceKey(projectId, name);
      form.reset();
      onServiceKeyGenerated(newKey);
    });
  }

  return (
    <Card>
      <Card.Header>
        <Card.Title>New service key</Card.Title>
      </Card.Header>
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <TextField isRequired name="name">
            <Label>Name</Label>
            <Input placeholder="Such as the app that will use it" />
            <FieldError />
          </TextField>
          <ErrorAlert error={generation.error} />
          <div>
            <Button type="submit" isPending={generation.isPending}>
              Generate key
            </Button>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}

type GeneratedKeyModalProps = {
  generatedKey: GeneratedServiceKey | null;
  onClose: () => void;
};

function GeneratedKeyModal({ generatedKey, onClose }: GeneratedKeyModalProps) {
  const [isCopied, setIsCopied] = useState(false);
  const copying = useAction();

  async function copyKey() {
    if (generatedKey === null) {
      return;
    }

    const succeeded = await copying.run(async () => {
      await navigator.clipboard.writeText(generatedKey.service_key);
    });
    setIsCopied(succeeded);
  }

  function close() {
    setIsCopied(false);
    copying.clearError();
    onClose();
  }

  return (
    <Modal.Backdrop isOpen={generatedKey !== null} isDismissable={false} isKeyboardDismissDisabled>
      <Modal.Container>
        <Modal.Dialog>
          <Modal.Header>
            <Modal.Heading>Your new service key</Modal.Heading>
          </Modal.Header>
          <Modal.Body className="flex flex-col gap-4">
            <p>
              Copy it into your app now. It is shown only this once, so if you lose it, generate
              a new key.
            </p>
            <TextField isReadOnly value={generatedKey?.service_key ?? ""}>
              <Label>Service key</Label>
              <Input />
            </TextField>
            <ErrorAlert error={copying.error} />
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onPress={copyKey}>
              {isCopied ? "Copied" : "Copy"}
            </Button>
            <Button onPress={close}>Done</Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}
