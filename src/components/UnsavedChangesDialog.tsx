import { useCallback } from 'react';

type DeleteAction = 'delete-table' | 'delete-column';

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  action: 'new-diagram' | 'import' | 'navigate' | DeleteAction;
  tableCount: number;
  columnCount: number;
  relationshipCount: number;
  itemName?: string;
  impactDetails?: string[];
}

export function UnsavedChangesDialog({
  isOpen,
  onConfirm,
  onCancel,
  action,
  tableCount,
  columnCount,
  relationshipCount,
  itemName,
  impactDetails,
}: UnsavedChangesDialogProps) {
  const isDeleteAction = action === 'delete-table' || action === 'delete-column';

  const itemLabel = useCallback((): string => {
    if (!itemName) return 'this item';
    return `“${itemName}”`;
  }, [itemName]);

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
      case 'delete-table':
        return 'delete the table';
      case 'delete-column':
        return 'delete the column';
      default:
        return 'continue';
    }
  }, [action]);

  const impactList = impactDetails && impactDetails.length > 0
    ? impactDetails.map((d) => `• ${d}`).join('\n')
    : '';

  if (!isOpen) return null;

  return (
    <div
      className="unsaved-changes-dialog"
      role="dialog"
      aria-modal="true"
      aria-label={isDeleteAction ? 'Confirm deletion' : 'Unsaved changes'}
    >
      <div className="unsaved-changes-dialog__overlay" />
      <div className="unsaved-changes-dialog__panel">
        <h2 className="unsaved-changes-dialog__title">
          {isDeleteAction ? 'Confirm deletion' : 'Unsaved changes'}
        </h2>
        {isDeleteAction ? (
          <>
            <p className="unsaved-changes-dialog__message">
              Deleting {itemLabel()} will also remove the following dependent items:
            </p>
            {impactList ? (
              <pre className="unsaved-changes-dialog__impact">{impactList}</pre>
            ) : null}
            <p className="unsaved-changes-dialog__confirm">
              Are you sure you want to {actionLabel()}?
            </p>
          </>
        ) : (
          <>
            <p className="unsaved-changes-dialog__message">
              You have unsaved changes ({itemsText}). Discarding them will lose your work.
            </p>
            <p className="unsaved-changes-dialog__confirm">
              Are you sure you want to {actionLabel()} and discard these changes?
            </p>
          </>
        )}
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
            aria-label="Confirm"
          >
            {isDeleteAction ? 'Delete' : 'Discard and ' + actionLabel()}
          </button>
        </div>
      </div>
    </div>
  );
}
