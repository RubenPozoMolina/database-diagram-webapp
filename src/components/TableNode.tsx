import React, { useCallback, useRef, useState } from 'react';
import {
  findPrimaryKeyColumns,
  type Column,
  type Table,
  type UniqueConstraint,
} from '../types/diagram';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';

/* Common SQL data types offered when editing a column inline. */
const DATA_TYPES = ['integer', 'varchar', 'text', 'boolean', 'date', 'timestamp', 'decimal'];

// Minimum size a table can be resized to. Enforced while resizing and keeps
// the header and at least one column row visible so the table remains usable.
const MIN_TABLE_WIDTH = 160;
const MIN_TABLE_HEIGHT = 80;

interface TableNodeProps {
  table: Table;
  uniqueConstraints?: UniqueConstraint[];
  onUpdatePosition: (id: string, x: number, y: number) => void;
  onColumnPositionUpdate?: (
    tableId: string,
    columnPositions: Map<string, { x: number; y: number }>,
  ) => void;
  onUpdateTable: (id: string, updates: Partial<Omit<Table, 'id'>>) => void;
  onDeleteTable: (tableId: string) => void;
  onAddColumn: (tableId: string, column: Omit<Column, 'id'>) => void;
  onRemoveColumn: (tableId: string, columnId: string) => void;
  onUpdateColumn: (
    tableId: string,
    columnId: string,
    updates: Partial<Omit<Column, 'id'>>,
  ) => void;
  onAddUniqueConstraint: (
    tableId: string,
    columnIds: string[],
    name?: string,
  ) => void;
  onRemoveUniqueConstraint: (constraintId: string) => void;
  onUpdateUniqueConstraint: (
    constraintId: string,
    updates: Partial<Omit<UniqueConstraint, 'id'>>,
  ) => void;
  /** When true, renders a selected border around the table node. */
  isSelected?: boolean;
  /** Called when the table is clicked for selection (not during a drag). */
  onSelect?: (tableId: string) => void;
  /** Number of relationships connected to this table (for impact details). */
  dependentRelationshipCount?: number;
}

export function TableNode({
  table,
  uniqueConstraints = [],
  onUpdatePosition,
  onColumnPositionUpdate,
  onUpdateTable,
  onDeleteTable,
  onAddColumn,
  onRemoveColumn,
  onUpdateColumn,
  onAddUniqueConstraint,
  onRemoveUniqueConstraint,
  onUpdateUniqueConstraint,
  isSelected = false,
  onSelect,
  dependentRelationshipCount = 0,
}: TableNodeProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const columnRefs = React.useRef<Map<string, React.RefObject<HTMLDivElement>>>(
    new Map(),
  );
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(table.name);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [editingColumn, setEditingColumn] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<string | null>(null);
  const [isConfirmDeleteTable, setIsConfirmDeleteTable] = useState(false);
  const [confirmRemoveColumnId, setConfirmRemoveColumnId] = useState<string | null>(
    null,
  );

  // If the column currently being edited is removed from the table (e.g. via
  // Remove column), leave edit mode so the stale edit row does not keep rendering.
  React.useEffect(() => {
    if (editingColumn && !table.columns.some((c) => c.id === editingColumn)) {
      setEditingColumn(null);
    }
  }, [editingColumn, table.columns]);

  // Drag / resize interaction state.
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const resizeStartRef = useRef<{
    width: number;
    height: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  // Tracks whether the pointer moved between press and release, so a pure
  // click (no drag) can be distinguished from the start of a drag operation.
  const clickStartRef = useRef<{ clientX: number; clientY: number } | null>(
    null,
  );
  const [newIndexName, setNewIndexName] = useState('');
  const [newIndexColumnId, setNewIndexColumnId] = useState<string | null>(null);
  const [editingConstraint, setEditingConstraint] = useState<string | null>(null);
  const [newConstraintName, setNewConstraintName] = useState('');
  const [newConstraintColumnIds, setNewConstraintColumnIds] = useState<string[]>([]);

  // Primary key columns, computed for the collapsed (keys-only) view.
  // Columns that are primary keys. Shown when the table is collapsed so the
  // user can see the table name and its keys only (FR-17).
  const pkColumns = React.useMemo(
    () => findPrimaryKeyColumns(table),
    [table.columns],
  );


  const getColumnRef = React.useCallback(
    (columnId: string): React.RefObject<HTMLDivElement> => {
      if (!columnRefs.current.has(columnId)) {
        columnRefs.current.set(columnId, React.createRef());
      }
      return columnRefs.current.get(columnId)!;
    },
    [],
  );

  /* ---- Drag to move ---- */
  const handleDragStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // Only left-click initiates a drag; ignore double-clicks (name editing).
      // detail is 0 for programmatic/synthetic events, 1 for real single clicks,
      // 2+ for double/triple clicks which should open the name editor instead.
      if (event.button !== 0 || event.detail > 1) return;
      event.preventDefault();
      setIsDragging(true);
      dragStartRef.current = {
        x: table.x,
        y: table.y,
        clientX: event.clientX,
        clientY: event.clientY,
      };
    },
    [table.x, table.y],
  );

  const handleDragMove = useCallback(
    (event: PointerEvent) => {
      if (!dragStartRef.current) return;
      const dx = event.clientX - dragStartRef.current.clientX;
      const dy = event.clientY - dragStartRef.current.clientY;
      onUpdatePosition(
        table.id,
        dragStartRef.current.x + dx,
        dragStartRef.current.y + dy,
      );
    },
    [table.id, onUpdatePosition],
  );

  const handleDragEnd = useCallback(() => {
    dragStartRef.current = null;
    setIsDragging(false);
  }, []);

  /* ---- Resize ---- */
  const handleResizeStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation(); // do not trigger table drag
      setIsResizing(true);
      resizeStartRef.current = {
        width: table.width,
        height: table.height,
        clientX: event.clientX,
        clientY: event.clientY,
      };
    },
    [table.width, table.height],
  );

  const handleResizeMove = useCallback(
    (event: PointerEvent) => {
      if (!resizeStartRef.current) return;
      const dx = event.clientX - resizeStartRef.current.clientX;
      const dy = event.clientY - resizeStartRef.current.clientY;
      const newWidth = Math.max(
        MIN_TABLE_WIDTH,
        resizeStartRef.current.width + dx,
      );
      const newHeight = Math.max(
        MIN_TABLE_HEIGHT,
        resizeStartRef.current.height + dy,
      );
      onUpdateTable(table.id, { width: newWidth, height: newHeight });
    },
    [table.id, onUpdateTable],
  );

  const handleResizeEnd = useCallback(() => {
    resizeStartRef.current = null;
    setIsResizing(false);
  }, []);

  /* ---- Delete ---- */
  const confirmDeleteTable = useCallback(() => {
    setIsConfirmDeleteTable(true);
  }, [setIsConfirmDeleteTable]);

  const handleConfirmDeleteTable = useCallback(() => {
    setIsConfirmDeleteTable(false);
    onDeleteTable(table.id);
  }, [table.id, onDeleteTable, setIsConfirmDeleteTable]);

  /* ---- Collapse / Expand ---- */
  const toggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => !prev);
  }, []);

  React.useEffect(() => {
    window.addEventListener('pointermove', handleDragMove);
    window.addEventListener('pointerup', handleDragEnd);
    window.addEventListener('pointermove', handleResizeMove);
    window.addEventListener('pointerup', handleResizeEnd);
    return () => {
      window.removeEventListener('pointermove', handleDragMove);
      window.removeEventListener('pointerup', handleDragEnd);
      window.removeEventListener('pointermove', handleResizeMove);
      window.removeEventListener('pointerup', handleResizeEnd);
    };
  }, [handleDragMove, handleDragEnd, handleResizeMove, handleResizeEnd]);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // offsetLeft/offsetTop are relative to the positioned offsetParent
    // (.diagram-canvas-wrapper), the same coordinate system as table.x/table.y
    // (set via left/top inline styles). getBoundingClientRect() returns
    // viewport coordinates, which never match table.x/table.y when the
    // centered canvas wrapper has a viewport offset, causing an infinite
    // re-render loop (model <- DOM <- model) that makes table children
    // (e.g. the "Add column" button) unstable for Playwright actionability checks.
    if (el.offsetLeft === table.x && el.offsetTop === table.y) return;
    onUpdatePosition(table.id, el.offsetLeft, el.offsetTop);
  }, [table.id, table.x, table.y, table.width, table.height, onUpdatePosition]);

  const columnIds = React.useMemo(
    () => table.columns.map((c) => c.id).join(','),
    [table.columns],
  );

  React.useEffect(() => {
    if (!onColumnPositionUpdate) return;
    const columnPositions = new Map<string, { x: number; y: number }>();
    for (const [columnId, refObj] of columnRefs.current) {
      const el = refObj.current;
      if (el) {
        // offsetLeft/offsetTop are relative to the positioned offsetParent
        // (.diagram-canvas-wrapper), the same coordinate system as table.x/table.y
        // (set via left/top inline styles). getBoundingClientRect() returns
        // viewport coordinates, which differ from DOM-relative coordinates and
        // can cause infinite re-render loops.
        columnPositions.set(columnId, { x: el.offsetLeft, y: el.offsetTop });
      }
    }
    onColumnPositionUpdate(table.id, columnPositions);
  }, [table.id, columnIds, onColumnPositionUpdate]);

  // Click-to-select: on mouse up, treat a pure click (no meaningful movement)
  // as a table selection.
  const handleTableMouseUp = useCallback(
    (event: Event) => {
      if (!clickStartRef.current) return;
      const mouseEvent = event as MouseEvent;
      const dx = Math.abs(mouseEvent.clientX - clickStartRef.current.clientX);
      const dy = Math.abs(mouseEvent.clientY - clickStartRef.current.clientY);
      // A pure click: pointer did not move meaningfully between press and release.
      if (dx < 4 && dy < 4 && onSelect) {
        onSelect(table.id);
      }
      clickStartRef.current = null;
    },
    [table.id, onSelect],
  );

  // Drag: follow the mouse and report the new position to the diagram so the
  // canvas updates when a table is moved.

  React.useEffect(() => {
    if (!isDragging || !dragStartRef.current) return;
    const start = dragStartRef.current;
    const handleMouseMove = (event: MouseEvent) => {
      const dx = event.clientX - start.clientX;
      const dy = event.clientY - start.clientY;
      onUpdatePosition(table.id, start.x + dx, start.y + dy);
    };
    const handleMouseUp = (event: MouseEvent) => {
      setIsDragging(false);
      dragStartRef.current = null;
      handleTableMouseUp(event);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, table.id, onUpdatePosition, handleTableMouseUp]);

  // Resize: follow the mouse and report the new size to the diagram so the
  // canvas updates when a table is resized.
  React.useEffect(() => {
    if (!isResizing || !resizeStartRef.current) return;
    const start = resizeStartRef.current;
    const handleMouseMove = (event: MouseEvent) => {
      const dw = event.clientX - start.clientX;
      const dh = event.clientY - start.clientY;
      const newWidth = Math.max(MIN_TABLE_WIDTH, start.width + dw);
      const newHeight = Math.max(MIN_TABLE_HEIGHT, start.height + dh);
      onUpdateTable(table.id, { width: newWidth, height: newHeight });
    };
    const handleMouseUp = () => {
      setIsResizing(false);
      resizeStartRef.current = null;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, table.id, onUpdateTable, MIN_TABLE_WIDTH, MIN_TABLE_HEIGHT]);

  const saveName = () => {
    const trimmed = nameInput.trim();
    if (trimmed && trimmed !== table.name) {
      onUpdateTable(table.id, { name: trimmed });
    }
    setEditingName(false);
  };

  const updateColumnField = useCallback(
    (columnId: string, updates: Partial<Column>) => {
      onUpdateColumn(table.id, columnId, updates);
    },
    [table.id, onUpdateColumn],
  );

  const handleTableMouseDown = useCallback(
    (event: React.MouseEvent) => {
      if (event.button !== 0) return;
      // Never start a drag from an interactive element (input, button, select).
      const target = event.target as HTMLElement;
      if (
        target.closest('input, button, select, textarea, [contenteditable="true"]')
      ) {
        return;
      }
      // Don't drag while a field is being edited.
      if (editingName || editingColumn || editingIndex || editingConstraint) {
        return;
      }
      setIsDragging(true);
      dragStartRef.current = {
        x: table.x,
        y: table.y,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      // Record the click origin so we can detect a pure click (no movement)
      // on mouse up and treat it as a table selection.
      clickStartRef.current = { clientX: event.clientX, clientY: event.clientY };
    },
    [
      table.x,
      table.y,
      editingName,
      editingColumn,
      editingIndex,
      editingConstraint,
    ],
  );

  const handleResizeMouseDown = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation();
      if (event.button !== 0) return;
      setIsResizing(true);
      resizeStartRef.current = {
        width: table.width,
        height: table.height,
        clientX: event.clientX,
        clientY: event.clientY,
      };
    },
    [table.width, table.height],
  );

  const addColumn = useCallback(() => {
    const newColumn: Omit<Column, 'id'> = {
      name: 'new_column',
      dataType: 'text',
      length: null,
      nullable: true,
      primaryKey: false,
      unique: false,
      comment: null,
    };
    onAddColumn(table.id, newColumn);
  }, [table.id, onAddColumn]);

  const confirmRemoveColumn = useCallback(
    (columnId: string) => {
      setConfirmRemoveColumnId(columnId);
    },
    [setConfirmRemoveColumnId],
  );

  const handleConfirmRemoveColumn = useCallback(
    (columnId: string) => {
      setConfirmRemoveColumnId(null);
      onRemoveColumn(table.id, columnId);
      if (editingColumn === columnId) {
        setEditingColumn(null);
      }
    },
    [table.id, onRemoveColumn, editingColumn, setConfirmRemoveColumnId],
  );

  const exitColumnEdit = () => {
    setEditingColumn(null);
  };

  const columnHasIndex = useCallback(
    (columnId: string) =>
      table.indexes.some((index) => index.columnIds.includes(columnId)),
    [table.indexes],
  );

  const addIndex = useCallback(() => {
    if (!newIndexColumnId || !newIndexName.trim()) return;
    onUpdateTable(table.id, {
      indexes: [
        ...table.indexes,
        {
          id: crypto.randomUUID(),
          tableId: table.id,
          name: newIndexName.trim(),
          columnIds: [newIndexColumnId],
        },
      ],
    });
    setNewIndexName('');
    setNewIndexColumnId(null);
    setEditingIndex(null);
  }, [table.id, table.indexes, newIndexColumnId, newIndexName, onUpdateTable]);

  const removeIndex = useCallback(
    (indexId: string) => {
      onUpdateTable(table.id, {
        indexes: table.indexes.filter((index) => index.id !== indexId),
      });
      if (editingIndex === indexId) {
        setEditingIndex(null);
      }
    },
    [table.id, table.indexes, editingIndex, onUpdateTable],
  );

  const startIndexEdit = (indexId: string) => {
    const index = table.indexes.find((i) => i.id === indexId);
    if (index) {
      setNewIndexName(index.name);
      setNewIndexColumnId(index.columnIds[0]);
      setEditingIndex(indexId);
    }
  };

  const saveIndexEdit = (indexId: string) => {
    if (!newIndexColumnId || !newIndexName.trim()) return;
    onUpdateTable(table.id, {
      indexes: table.indexes.map((index) =>
        index.id === indexId
          ? { ...index, name: newIndexName.trim(), columnIds: [newIndexColumnId] }
          : index,
      ),
    });
    setNewIndexName('');
    setNewIndexColumnId(null);
    setEditingIndex(null);
  };

  const cancelIndexEdit = () => {
    setNewIndexName('');
    setNewIndexColumnId(null);
    setEditingIndex(null);
  };

  const addUniqueConstraint = useCallback(() => {
    if (!newConstraintName.trim() || newConstraintColumnIds.length === 0) return;
    onAddUniqueConstraint(
      table.id,
      newConstraintColumnIds,
      newConstraintName.trim(),
    );
    setNewConstraintName('');
    setNewConstraintColumnIds([]);
    setEditingConstraint(null);
  }, [
    table.id,
    newConstraintName,
    newConstraintColumnIds,
    onAddUniqueConstraint,
  ]);

  const removeUniqueConstraint = useCallback(
    (constraintId: string) => {
      onRemoveUniqueConstraint(constraintId);
      if (editingConstraint === constraintId) {
        setEditingConstraint(null);
      }
    },
    [onRemoveUniqueConstraint, editingConstraint],
  );

  const startConstraintEdit = (constraintId: string) => {
    const constraint = uniqueConstraints.find((uc) => uc.id === constraintId);
    if (constraint) {
      setNewConstraintName(constraint.name ?? '');
      setNewConstraintColumnIds([...constraint.columnIds]);
      setEditingConstraint(constraintId);
    }
  };

  const saveConstraintEdit = (constraintId: string) => {
    if (!newConstraintName.trim() || newConstraintColumnIds.length === 0) return;
    onUpdateUniqueConstraint(constraintId, {
      name: newConstraintName.trim(),
      columnIds: newConstraintColumnIds,
    });
    setNewConstraintName('');
    setNewConstraintColumnIds([]);
    setEditingConstraint(null);
  };

  const cancelConstraintEdit = () => {
    setNewConstraintName('');
    setNewConstraintColumnIds([]);
    setEditingConstraint(null);
  };

  const toggleConstraintColumn = useCallback((columnId: string) => {
    setNewConstraintColumnIds((prev) =>
      prev.includes(columnId)
        ? prev.filter((cid) => cid !== columnId)
        : [...prev, columnId],
    );
  }, []);

  const buildTableImpactDetails = useCallback((): string[] => {
    const details: string[] = [];
    if (table.columns.length > 0) {
      details.push(`${table.columns.length} column${table.columns.length !== 1 ? 's' : ''}`);
    }
    if (table.indexes.length > 0) {
      details.push(`${table.indexes.length} index${table.indexes.length !== 1 ? 'es' : ''}`);
    }
    if (dependentRelationshipCount > 0) {
      details.push(
        `${dependentRelationshipCount} relationship${dependentRelationshipCount !== 1 ? 's' : ''}`,
      );
    }
    const ucCount = uniqueConstraints.length;
    if (ucCount > 0) {
      details.push(`${ucCount} unique constraint${ucCount !== 1 ? 's' : ''}`);
    }
    return details;
  }, [table.columns, table.indexes, dependentRelationshipCount, uniqueConstraints]);

  const buildColumnImpactDetails = useCallback(
    (columnId: string): string[] => {
      const details: string[] = [];
      const column = table.columns.find((c) => c.id === columnId);
      const columnName = column?.name ?? '';
      const indexCount = table.indexes.filter((i) => i.columnIds.includes(columnId)).length;
      if (indexCount > 0) {
        details.push(`${indexCount} index${indexCount !== 1 ? 'es' : ''} on column “${columnName}”`);
      }
      const ucRefs = uniqueConstraints.filter((uc) => uc.columnIds.includes(columnId)).length;
      if (ucRefs > 0) {
        details.push(`${ucRefs} unique constraint${ucRefs !== 1 ? 's' : ''} referencing column “${columnName}”`);
      }
      return details;
    },
    [table.columns, table.indexes, uniqueConstraints],
  );

  return (
    <>
      <div
        ref={ref}
        className="table-node"
        style={{
          left: table.x,
          top: table.y,
          width: table.width,
          height: table.height,
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
          border: isSelected ? '3px solid #0066cc' : '2px solid transparent',
          borderRadius: '4px',
          boxSizing: 'border-box',
          outline: isSelected ? '2px solid #4da6ff' : 'none',
          outlineOffset: '-2px',
          backgroundColor: isSelected ? 'rgba(0, 102, 204, 0.05)' : 'transparent',
        }}
        role="region"
        aria-label={`Table ${table.name}`}
        aria-grabbed={isDragging}
        data-selected={isSelected}
        onMouseDown={handleTableMouseDown}
        onMouseUp={(reactEvent) => handleTableMouseUp(reactEvent.nativeEvent)}
        onClick={(event) => event.stopPropagation()}
      >
      <div
        className="table-header"
        onDoubleClick={() => setEditingName(true)}
        onPointerDown={handleDragStart}
        style={{
          cursor: isDragging ? 'grabbing' : 'grab',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          {editingName ? (
            <input
              className="table-name-input"
              autoFocus
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  saveName();
                }
                if (event.key === 'Escape') {
                  setNameInput(table.name);
                  setEditingName(false);
                }
              }}
              onBlur={saveName}
            />
          ) : (
            <span className="table-name">{table.name}</span>
          )}
        </div>
        <button
          type="button"
          className="collapse-table"
          onClick={toggleCollapse}
          aria-label={isCollapsed ? `Expand table ${table.name}` : `Collapse table ${table.name}`}
        >
          {isCollapsed ? 'Expand' : 'Collapse'}
        </button>
        <button
          type="button"
          className="delete-table"
          onClick={confirmDeleteTable}
          aria-label={`Delete table ${table.name}`}
        >
          Delete
        </button>
      </div>
      {isCollapsed ? (
        // Collapsed: show only the table name and its keys (primary key columns).
        <div className="table-keys-only">
          <span className="keys-only-label">Keys:</span>
          {pkColumns.map((column) => (
            <span
              key={column.id}
              className="pk-key"
              title={`Primary key: ${column.name}`}
              aria-label={`Primary key ${column.name}`}
            >
              🔑 PK {column.name}
            </span>
          ))}
          {pkColumns.length === 0 && (
            <span className="keys-only-label">No primary key</span>
          )}
        </div>
      ) : (
        <div className="table-columns">
          {table.columns.map((column) => (
            <div
              key={column.id}
              ref={getColumnRef(column.id)}
              className={`table-column ${editingColumn === column.id ? 'editing' : ''}`}
              title={column.primaryKey ? 'PK' : ''}
            >
            {editingColumn === column.id ? (
              <div className="column-edit-row">
                <input
                  className="column-name-input"
                  autoFocus
                  value={column.name}
                  onChange={(event) =>
                    updateColumnField(column.id, { name: event.target.value })
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      exitColumnEdit();
                    }
                    if (event.key === 'Escape') {
                      exitColumnEdit();
                    }
                  }}
                  onBlur={exitColumnEdit}
                />
                <select
                  className="column-type-select"
                  value={column.dataType}
                  onChange={(event) =>
                    updateColumnField(column.id, { dataType: event.target.value })
                  }
                >
                  {DATA_TYPES.map((dataType) => (
                    <option key={dataType} value={dataType}>
                      {dataType}
                    </option>
                  ))}
                </select>
                <label className="nullable-checkbox-label">
                  <input
                    type="checkbox"
                    className="nullable-checkbox"
                    checked={column.nullable}
                    onChange={(event) =>
                      updateColumnField(column.id, {
                        nullable: event.target.checked,
                      })
                    }
                    aria-label={`Nullable for ${column.name}`}
                  />
                  <span className="nullable-checkbox-text">Nullable</span>
                </label>
                <label className="pk-checkbox-label">
                  <input
                    type="checkbox"
                    className="pk-checkbox"
                    checked={column.primaryKey}
                    onChange={(event) =>
                      updateColumnField(column.id, {
                        primaryKey: event.target.checked,
                      })
                    }
                    aria-label={`Primary key for ${column.name}`}
                  />
                  <span className="pk-checkbox-text">PK</span>
                </label>
                <input
                  className="column-default-input"
                  type="text"
                  value={column.defaultValue ?? ''}
                  placeholder="Default"
                  title="Default value"
                  onChange={(event) =>
                    updateColumnField(column.id, {
                      defaultValue: event.target.value || undefined,
                    })
                  }
                  onBlur={() => setEditingColumn(null)}
                />
                <button
                  type="button"
                  className="remove-column"
                  onClick={() => confirmRemoveColumn(column.id)}
                  aria-label={`Remove column ${column.name}`}
                >
                  Remove
                </button>
              </div>
            ) : (
              <span
                className="column-text"
                title={
              [column.primaryKey ? 'PK' : null, columnHasIndex(column.id) ? 'IX' : null]
                .filter(Boolean)
                .join(' ')
            }
                onDoubleClick={() => setEditingColumn(column.id)}
              >
                {column.name}: {column.dataType}
                {column.primaryKey && (
                  <span className="pk-badge" aria-label="Primary key">
                    🔑 PK
                  </span>
                )}
                {columnHasIndex(column.id) && (
                  <span className="index-badge" aria-label="Indexed">IX</span>
                )}
              </span>
            )}
          </div>
        ))}
        <div className="table-indexes">
          <h3 className="indexes-title">Indexes</h3>
            {editingIndex !== null ? (
              <div className="index-edit-row">
                <input
                  className="index-name-input"
                  autoFocus
                  value={newIndexName}
                  onChange={(event) => setNewIndexName(event.target.value)}
                  placeholder="Index name"
                  aria-label="Index name"
                />
                <select
                  className="index-column-select"
                  value={newIndexColumnId ?? ''}
                  onChange={(event) =>
                    setNewIndexColumnId(event.target.value || null)
                  }
                  aria-label="Column to index"
                >
                  <option value="">Select column</option>
                  {table.columns.map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="save-index"
                  onClick={() =>
                    editingIndex === 'new'
                      ? addIndex()
                      : saveIndexEdit(editingIndex as string)
                  }
                  disabled={!newIndexColumnId || !newIndexName.trim()}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="cancel-index"
                  onClick={cancelIndexEdit}
                >
                  Cancel
                </button>
              </div>
            ) : null}
            <ul className="index-list">
              {table.indexes.map((index) => {
                const column = table.columns.find((c) =>
                  index.columnIds.includes(c.id),
                );
                return (
                  <li key={index.id} className="index-item">
                    <span className="index-name">{index.name}</span>
                    <span className="index-column">
                      on {column ? column.name : 'unknown column'}
                    </span>
                    {editingIndex === index.id ? null : (
                      <>
                        <button
                          type="button"
                          className="edit-index"
                          onClick={() => startIndexEdit(index.id)}
                          aria-label={`Edit index ${index.name}`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="remove-index"
                          onClick={() => removeIndex(index.id)}
                          aria-label={`Remove index ${index.name}`}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="add-index"
              onClick={() => {
                setNewIndexName('');
                setNewIndexColumnId(null);
                setEditingIndex('new');
              }}
              aria-label="Add a new index to this table"
            >
              + Add index
            </button>
          </div>

          <div className="table-unique-constraints">
            <h3 className="constraints-title">Unique constraints</h3>
            {editingConstraint !== null ? (
              <div className="constraint-edit-row">
                <input
                  className="constraint-name-input"
                  autoFocus
                  value={newConstraintName}
                  onChange={(event) =>
                    setNewConstraintName(event.target.value)
                  }
                  placeholder="Constraint name"
                  aria-label="Unique constraint name"
                />
                {table.columns.map((column) => (
                  <label
                    key={column.id}
                    className="constraint-checkbox-label"
                  >
                    <input
                      type="checkbox"
                      checked={
                        newConstraintColumnIds.includes(column.id)
                      }
                      onChange={() => toggleConstraintColumn(column.id)}
                      aria-label={`Include ${column.name} in unique constraint`}
                    />
                    <span className="constraint-checkbox-text">
                      {column.name}
                    </span>
                  </label>
                ))}
                <button
                  type="button"
                  className="save-constraint"
                  onClick={() =>
                    editingConstraint === 'new'
                      ? addUniqueConstraint()
                      : saveConstraintEdit(editingConstraint as string)
                  }
                  disabled={
                    !newConstraintName.trim() ||
                    newConstraintColumnIds.length === 0
                  }
                >
                  Save
                </button>
                <button
                  type="button"
                  className="cancel-constraint"
                  onClick={cancelConstraintEdit}
                >
                  Cancel
                </button>
              </div>
            ) : null}
            <ul className="constraint-list">
              {uniqueConstraints.map((constraint) => {
                const columnNames = table.columns
                  .filter((c) => constraint.columnIds.includes(c.id))
                  .map((c) => c.name)
                  .join(', ');
                return (
                  <li key={constraint.id} className="constraint-item">
                    <span className="constraint-name">
                      {constraint.name || 'Unnamed constraint'}
                    </span>
                    <span className="constraint-columns">
                      on {columnNames}
                    </span>
                    {editingConstraint === constraint.id ? null : (
                      <>
                        <button
                          type="button"
                          className="edit-constraint"
                          onClick={() => startConstraintEdit(constraint.id)}
                          aria-label={`Edit unique constraint ${constraint.name || constraint.id}`}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="remove-constraint"
                          onClick={() => removeUniqueConstraint(constraint.id)}
                          aria-label={`Remove unique constraint ${constraint.name || constraint.id}`}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="add-constraint"
              onClick={() => {
                setNewConstraintName('');
                setNewConstraintColumnIds([]);
                setEditingConstraint('new');
              }}
              aria-label="Add a new unique constraint to this table"
            >
              + Add unique constraint
            </button>
          </div>

        <button
          type="button"
          className="add-column"
          onClick={addColumn}
          aria-label="Add a new column to this table"
        >
          + Add column
        </button>
      </div>
      )}

      {!isCollapsed && uniqueConstraints.length > 0 && (
        <div className="table-unique-constraints">
          <span className="unique-constraints-label">Unique constraints:</span>
          {uniqueConstraints.map((uc) => {
            const columnNames = table.columns
              .filter((c) => uc.columnIds.includes(c.id))
              .map((c) => c.name)
              .join(', ');
            return (
              <span
                key={uc.id}
                className="unique-constraint-badge"
                title={`Unique constraint${uc.name ? ` (${uc.name})` : ''} on ${columnNames}`}
              >
                UQ
              </span>
            );
          })}
        </div>
      )}
      <div
        data-testid="table-resize-handle"
        className="table-resize-handle resize-handle"
        onMouseDown={handleResizeMouseDown}
        onPointerDown={handleResizeStart}
        aria-label="Resize table"
        role="button"
        aria-roledescription="resize handle"
      />
    </div>
    {isConfirmDeleteTable && (
      <UnsavedChangesDialog
        isOpen={isConfirmDeleteTable}
        onConfirm={handleConfirmDeleteTable}
        onCancel={() => setIsConfirmDeleteTable(false)}
        action="delete-table"
        itemName={table.name}
        tableCount={table.columns.length}
        columnCount={table.columns.length}
        relationshipCount={dependentRelationshipCount}
        impactDetails={buildTableImpactDetails()}
      />
    )}
    {confirmRemoveColumnId !== null && (
      <UnsavedChangesDialog
        isOpen={confirmRemoveColumnId !== null}
        onConfirm={() => handleConfirmRemoveColumn(confirmRemoveColumnId!)}
        onCancel={() => setConfirmRemoveColumnId(null)}
        action="delete-column"
        itemName={table.columns.find((c) => c.id === confirmRemoveColumnId)?.name}
        tableCount={0}
        columnCount={0}
        relationshipCount={0}
        impactDetails={buildColumnImpactDetails(confirmRemoveColumnId!)}
      />
    )}
    </>
  );
}
