import { useCallback } from 'react';

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  action: 'new-diagram' | 'import' | 'navigate';
  tableCount: number;
  columnCount: number;
  relationshipCount: number;
}

export function UnsavedChangesDialog({
  isOpen,
  onConfirm,
  onCancel,
  action,
  tableCount,
  columnCount,
  relationshipCount,
}: UnsavedChangesDialogProps) {
  const items: string[] = [];
  if (tableCount > 0) items.push(`${tableCount} table${tableCount !== 1 ? 's' : ''}`);
  if (columnCount > 0) items.push(`${columnCount} column${columnCount !== 1 ? 's' : ''}`);
  if (relationshipCount > 0) items.push(`${relationshipCount} relationship${relationshipCount !== 1 ? 's' : ''}`);

  const itemList = items.length > 0 ? items.join(', ') : 'no changes';
  const itemsText = items.length > 1
    ? items.slice(0, -1).join(', ') + ', and ' + items[items.length - 1]
    : itemList;

  const actionLabel = useCallback((): string => {
    switch (action) {
      case 'new-diagram':
        return 'create a new diagram';
      case 'import':
        return 'import a diagram';
      case 'navigate':
        return 'navigate away';
      default:
        return 'continue';
    }
  }, [action]);

  if (!isOpen) return null;

  return (
    <div
      className="unsaved-changes-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Unsaved changes"
    >
      <div className="unsaved-changes-dialog__overlay" />
      <div className="unsaved-changes-dialog__panel">
        <h2 className="unsaved-changes-dialog__title">
          Unsaved changes
        </h2>
        <p className="unsaved-changes-dialog__message">
          You have unsaved changes ({itemsText}). Discarding them will lose your work.
        </p>
        <p className="unsaved-changes-dialog__confirm">
          Are you sure you want to {actionLabel()} and discard these changes?
        </p>
        <div className="unsaved-changes-dialog__actions">
          <button
            type="button"
            className="unsaved-changes-dialog__button unsaved-changes-dialog__button--cancel"
            onClick={onCancel}
            aria-label="Cancel and keep editing"
          >
            Cancel
          </button>
          <button
            type="button"
            className="unsaved-changes-dialog__button unsaved-changes-dialog__button--confirm"
            onClick={onConfirm}
            aria-label="Confirm and discard changes"
          >
            Discard and {actionLabel()}
          </button>
        </div>
      </div>
    </div>
  );
}
