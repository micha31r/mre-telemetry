import { AlertDialog, Button } from "@heroui/react";
import { ErrorAlert, useAction } from "@mre/auth-web";
import { useState } from "react";
import type { ReactNode } from "react";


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

  function confirmDeletion() {
    deletion.run(async () => {
      await onConfirm();
      setIsOpen(false);
    });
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
