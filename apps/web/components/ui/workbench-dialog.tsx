"use client";

import { useState, type ReactElement, type ReactNode } from "react";
import { Dialog, DialogContent } from "./dialog";

/**
 * Uses the shared dialog's focus trap, dismissal and portal for forms whose
 * responsive layout is still owned by their route. The portal stays in that
 * route so the existing layout selectors also apply to the dialog.
 */
export function WorkbenchDialog({
  children,
  onClose,
  busy = false,
  dismissOnBackdrop = false,
}: {
  children: ReactElement<{ children?: ReactNode }>;
  onClose: () => void;
  busy?: boolean;
  dismissOnBackdrop?: boolean;
}) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);

  return (
    <div className="workbench-dialog-host" ref={setContainer}>
      {container ? (
        <Dialog
          open
          disablePointerDismissal={!dismissOnBackdrop || busy}
          onOpenChange={(open) => {
            if (!open && !busy) onClose();
          }}
        >
          <DialogContent
            className="workbench-dialog-content tw:gap-0 tw:p-0 tw:ring-0 tw:sm:max-w-none"
            container={container}
            render={children}
            showCloseButton={false}
          >
            {children.props.children}
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
