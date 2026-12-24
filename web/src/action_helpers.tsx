import { Alert, AlertDialog, Button } from "@heroui/react";
import { useState } from "react";
import type { ReactNode } from "react";


export function useAction() {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  /**
   * Runs the action and keeps its error for an ErrorAlert. Returns true when
   * the action finished without an error.
   */
  async function run(action: () => Promise<void>): Promise<boolean> {
    setIsPending(true);
    setError(null);

    try {
      await action();
      return true;
    } catch (caughtError) {
      setError(caughtError);
      return false;
    } finally {
      setIsPending(false);
    }
  }

  function clearError() {
    setError(null);
  }

  return {
    isPending,
    error,
    run,
    clearError,
  };
}

export function readFormField(fields: FormData, name: string): string {
  const value = fields.get(name);

  if (typeof value === "string") {
    return value;
  }

  return "";
}

export function ErrorAlert({ error }: { error: unknown }) {
  if (error === null) {
    return null;
  }

  let message = "Something went wrong. Try again.";

  if (error instanceof Error) {
    message = error.message;
  }

  return (
    <Alert status="danger">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{message}</Alert.Title>
      </Alert.Content>
    </Alert>
  );
}

export function SuccessAlert({ message }: { message: string | null }) {
  if (message === null) {
    return null;
  }

  return (
    <Alert status="success">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{message}</Alert.Title>
      </Alert.Content>
    </Alert>
  );
}

type ConfirmDeleteButtonProps = {
  buttonLabel: string;
  heading: string;
  children: ReactNode;
  isDisabled?: boolean;
  onConfirm: () => Promise<void>;
};

/**
 * Shows a danger button that opens a confirmation dialog. The dialog stays
 * open while onConfirm runs, and shows its error if it fails.
 */
export function ConfirmDeleteButton({
  buttonLabel,
  heading,
  children,
  isDisabled = false,
  onConfirm,
}: ConfirmDeleteButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const deletion = useAction();

  function openDialog() {
    deletion.clearError();
    setIsOpen(true);
  }

  async function confirmDeletion() {
    const succeeded = await deletion.run(onConfirm);

    if (succeeded) {
      setIsOpen(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="danger" isDisabled={isDisabled} onPress={openDialog}>
        {buttonLabel}
      </Button>
      <AlertDialog.Backdrop isOpen={isOpen} onOpenChange={setIsOpen}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>{heading}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-4">
              {children}
              <ErrorAlert error={deletion.error} />
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" isDisabled={deletion.isPending}>
                Cancel
              </Button>
              <Button variant="danger" isPending={deletion.isPending} onPress={confirmDeletion}>
                Delete
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
