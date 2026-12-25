import { Plus, TrashBin } from "@gravity-ui/icons";
import {
  Button,
  Description,
  EmptyState,
  FieldError,
  Input,
  Label,
  Modal,
  Switch,
  Table,
  TextField,
} from "@heroui/react";
import { ErrorAlert, FormDialog, readField, useAction } from "@mre/auth-web";
import { useEffect, useState } from "react";

import { renderLoadingRows } from "./loading_rows";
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">Your apps use these to add items.</p>
        <NewServiceKeyDialog projectId={projectId} onServiceKeyGenerated={showGeneratedKey} />
      </div>
      <ErrorAlert error={loading.error} />
      {serviceKeys === null && loading.error !== null ? null : (
        <ServiceKeyTable serviceKeys={serviceKeys} onServiceKeyDeleted={loadServiceKeys} />
      )}
      <GeneratedKeyModal generatedKey={generatedKey} onClose={() => setGeneratedKey(null)} />
    </div>
  );
}

type ServiceKeyTableProps = {
  // Null while they load.
  serviceKeys: ServiceKey[] | null;
  onServiceKeyDeleted: () => void;
};

function ServiceKeyTable({ serviceKeys, onServiceKeyDeleted }: ServiceKeyTableProps) {
  return (
    <Table>
      <Table.ScrollContainer>
        <Table.Content aria-label="Service keys">
          <Table.Header>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>What it can do</Table.Column>
            <Table.Column>
              <span className="sr-only">Actions</span>
            </Table.Column>
          </Table.Header>
          <Table.Body
            renderEmptyState={() => (
              <EmptyState className="py-10 text-center">
                This project has no service keys yet.
              </EmptyState>
            )}
          >
            {serviceKeys?.map((serviceKey) => (
              <Table.Row key={serviceKey.id} id={serviceKey.id}>
                <Table.Cell className="font-medium">{serviceKey.name}</Table.Cell>
                <Table.Cell>
                  {serviceKey.can_delete ? "Add and delete items" : "Add items"}
                </Table.Cell>
                <Table.Cell>
                  <div className="flex justify-end">
                    <FormDialog
                      trigger={
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${serviceKey.name}`}
                        >
                          <TrashBin />
                        </Button>
                      }
                      title={`Delete ${serviceKey.name}?`}
                      description="Apps that use this key will stop working."
                      submitLabel="Delete"
                      submitVariant="danger"
                      onSubmit={async () => {
                        await deleteServiceKey(serviceKey.id);
                        onServiceKeyDeleted();
                      }}
                    />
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

type NewServiceKeyDialogProps = {
  projectId: string;
  onServiceKeyGenerated: (newKey: GeneratedServiceKey) => void;
};

function NewServiceKeyDialog({ projectId, onServiceKeyGenerated }: NewServiceKeyDialogProps) {
  async function generateKey(fields: FormData) {
    const name = readField(fields, "name");
    const canDelete = readField(fields, "can_delete") === "on";
    const newKey = await generateServiceKey(projectId, name, canDelete);
    onServiceKeyGenerated(newKey);
  }

  return (
    <FormDialog
      trigger={
        <Button>
          <Plus />
          New service key
        </Button>
      }
      title="New service key"
      submitLabel="Generate key"
      onSubmit={generateKey}
    >
      <TextField isRequired name="name" variant="secondary">
        <Label>Name</Label>
        <Input placeholder="Such as the app that will use it" />
        <FieldError />
      </TextField>
      <Switch name="can_delete" value="on">
        <Switch.Content>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
          Can also delete
        </Switch.Content>
        <Description>
          Only for apps that delete items themselves. A leaked key could delete them too.
        </Description>
      </Switch>
    </FormDialog>
  );
}

type GeneratedKeyModalProps = {
  generatedKey: GeneratedServiceKey | null;
  onClose: () => void;
};

function GeneratedKeyModal({ generatedKey, onClose }: GeneratedKeyModalProps) {
  const [isCopied, setIsCopied] = useState(false);
  const copying = useAction();

  function copyKey() {
    if (generatedKey === null) {
      return;
    }

    copying.run(async () => {
      await navigator.clipboard.writeText(generatedKey.service_key);
      setIsCopied(true);
    });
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
            <p>Copy it now, it is only shown once.</p>
            <TextField isReadOnly value={generatedKey?.service_key ?? ""} variant="secondary">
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
