import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Column,
  createColumn,
  createEmptyDiagram,
  createIndex,
  createUniqueConstraint,
  Diagram,
  Index,
  Relationship,
  Table,
  UniqueConstraint,
} from '../types/diagram';
import { serializeDiagram } from '../serialization/diagramSerializer';
import { deserializeJson } from '../serialization/diagramDeserializer';

export type Alignment = 'left' | 'right' | 'center' | 'top' | 'bottom' | 'middle';

/**
 * localStorage key under which the most recent diagram is persisted so it can
 * be restored on reload (FR-51). Connection credentials are never stored here;
 * they live in memory only (see useConnection).
 */
export const LOCAL_STORAGE_KEY = 'database-diagram-webapp:latest-diagram';

interface UseDiagramReturn {
  diagram: Diagram;
  isDirty: boolean;
  selectedTableIds: Set<string>;
  canUndo: boolean;
  canRedo: boolean;
  createNewDiagram: (name?: string) => void;
  setDiagram: (diagram: Diagram) => void;
  markClean: () => void;
  undo: () => void;
  redo: () => void;
  addTable: (table: Omit<Table, 'id'>) => void;
  removeTable: (tableId: string) => void;
  updateTable: (
    tableId: string,
    updates: Partial<Omit<Table, 'id'>>,
  ) => void;
  addRelationship: (relationship: Omit<Relationship, 'id'>) => void;
  removeRelationship: (relationshipId: string) => void;
  updateTablePosition: (
    tableId: string,
    position: { x: number; y: number },
  ) => void;
  addIndex: (tableId: string, index: Omit<Index, 'id' | 'tableId'>) => void;
  removeIndex: (tableId: string, indexId: string) => void;
  updateIndex: (
    tableId: string,
    indexId: string,
    updates: Partial<Omit<Index, 'id'>>,
  ) => void;
  addUniqueConstraint: (
    tableId: string,
    columnIds: string[],
    name?: string,
  ) => void;
  removeUniqueConstraint: (constraintId: string) => void;
  updateUniqueConstraint: (
    constraintId: string,
    updates: Partial<Omit<UniqueConstraint, 'id'>>,
  ) => void;
  addColumn: (tableId: string, column: Omit<Column, 'id'>) => void;
  removeColumn: (tableId: string, columnId: string) => void;
  updateColumn: (
    tableId: string,
    columnId: string,
    updates: Partial<Omit<Column, 'id'>>,
  ) => void;
  /* ---- FR-16: multi-select, align, auto-arrange ---- */
  selectTable: (tableId: string, multiSelect?: boolean) => void;
  selectAllTables: () => void;
  clearSelection: () => void;
  alignTables: (alignment: Alignment) => void;
  autoArrangeTables: () => void;
  /** True when the current diagram was restored from localStorage on mount (FR-51). */
  restoredFromLocalStorage: boolean;
}

/**
 * Maximum number of history entries kept. Older entries are dropped
 * when the stack grows beyond this limit, bounding memory usage.
 */
const MAX_HISTORY_DEPTH = 50;

export function useDiagram(initialName?: string): UseDiagramReturn {
  const [diagram, setDiagramState] = useState<Diagram>(() => {
    // FR-51: Restore the most recent diagram from localStorage on mount.
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      try {
        restoredFromLocalStorageRef.current = true;
        return deserializeJson(JSON.parse(saved));
      } catch {
        // Corrupted or invalid saved data; start with an empty diagram.
      }
    }
    return createEmptyDiagram(initialName);
  });
  const [isDirty, setDirty] = useState(false);
  const [restoredFromLocalStorage, setRestoredFromLocalStorage] = useState(false);
  const restoredFromLocalStorageRef = useRef(false);
  const [selectedTableIds, setSelectedTableIds] = useState<Set<string>>(
    new Set(),
  );

  // Tracks the latest committed diagram state. Updated during every render
  // so event handlers can snapshot the pre-mutation state for history.
  // Event handlers are NOT double-invoked by React StrictMode, so pushing
  // history here avoids the duplicate-history bug that StrictMode causes
  // when pushHistory is called inside a setState functional updater.
  const diagramRef = useRef(diagram);

  // Tracks the latest committed selection. Used by alignTables and
  // autoArrangeTables so they read the current selection even when called
  // in the same act() as selectAllTables/selectTable (where the closure
  // value of selectedTableIds may be stale).
  const selectedTableIdsRef = useRef(selectedTableIds);

  // Keep both refs in sync with the latest state after every render.
  useEffect(() => {
    diagramRef.current = diagram;
    selectedTableIdsRef.current = selectedTableIds;
  }, [diagram, selectedTableIds]);

  // FR-51: Sync the restored-from-localStorage flag to state after mount so
  // components can show a "diagram restored" notice.
  useEffect(() => {
    setRestoredFromLocalStorage(restoredFromLocalStorageRef.current);
  }, []);

  // FR-51: Persist the diagram to localStorage whenever it changes so it can
  // be restored on reload. localStorage failures (disabled, quota) are ignored.
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify(serializeDiagram(diagram)),
      );
    } catch {
      // Ignore: localStorage may be disabled or quota exceeded.
    }
  }, [diagram]);

  // History stacks for undo/redo. `past` holds previous diagram states
  // (most recent at the end), `future` holds states that were undone
  // (most recent at the end). Both store deep-cloned Diagram snapshots.
  const past = useRef<Diagram[]>([]);
  const future = useRef<Diagram[]>([]);

  const markDirty = useCallback(() => {
    setDirty(true);
  }, []);

  const markClean = useCallback(() => {
    setDirty(false);
  }, []);

  const createNewDiagram = useCallback((name?: string) => {
    setDiagramState(createEmptyDiagram(name));
    setDirty(false);
    past.current = [];
    future.current = [];
    // FR-51: Clear the persisted diagram when starting a new diagram.
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {
      // Ignore.
    }
    setRestoredFromLocalStorage(false);
    restoredFromLocalStorageRef.current = false;
  }, []);

  const loadDiagram = useCallback((next: Diagram) => {
    setDiagramState(next);
    setDirty(false);
    past.current = [];
    future.current = [];
  }, []);

  /**
   * Pushes the given diagram onto the past stack and clears the future
   * stack. Called before every mutating operation so the previous state
   * can be restored by undo().
   */
  const pushHistory = useCallback((current: Diagram) => {
    // Dedup by reference equality: don't push the same diagram object twice.
    if (past.current.length > 0 && past.current[past.current.length - 1] === current) {
      return;
    }
    past.current.push(current);
    if (past.current.length > MAX_HISTORY_DEPTH) {
      past.current = past.current.slice(-MAX_HISTORY_DEPTH);
    }
    future.current = [];
  }, []);

  /**
   * Applies an updater function to the current diagram, recording the
   * previous state in history first. All diagram mutations go through
   * this helper so they are undoable. The updater receives the latest
   * diagram state, so multiple mutations in the same event handler are
   * applied sequentially.
   */
  const mutate = useCallback(
    (updater: (prev: Diagram) => Diagram) => {
      pushHistory(diagramRef.current);
      setDiagramState((prev) => updater(prev));
      markDirty();
    },
    [pushHistory, markDirty],
  );

  const undo = useCallback(() => {
    if (past.current.length === 0) return;
    future.current.push(diagramRef.current);
    const previous = past.current.pop()!;
    setDiagramState(previous);
    markDirty();
  }, []);

  const redo = useCallback(() => {
    if (future.current.length === 0) return;
    past.current.push(diagramRef.current);
    const next = future.current.pop()!;
    setDiagramState(next);
    markDirty();
  }, []);

  const canUndo = past.current.length > 0;
  const canRedo = future.current.length > 0;

  const addTable = useCallback(
    (table: Omit<Table, 'id'>) => {
      mutate((prev) => {
        const newTable: Table = { ...table, id: crypto.randomUUID() };
        return {
          ...prev,
          tables: [...prev.tables, newTable],
        };
      });
    },
    [mutate],
  );

  const updateTable = useCallback(
    (tableId: string, updates: Partial<Omit<Table, 'id'>>) => {
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, ...updates } : t,
        ),
      }));
    },
    [mutate],
  );

  const removeTable = useCallback((tableId: string) => {
    mutate((prev) => ({
      ...prev,
      tables: prev.tables.filter((t) => t.id !== tableId),
      relationships: prev.relationships.filter(
        (r) => r.sourceTableId !== tableId && r.targetTableId !== tableId,
      ),
      uniqueConstraints: prev.uniqueConstraints.filter(
        (uc) => uc.tableId !== tableId,
      ),
    }));
  }, [mutate]);

  const addRelationship = useCallback(
    (relationship: Omit<Relationship, 'id'>) => {
      const newRelationship: Relationship = {
        ...relationship,
        id: crypto.randomUUID(),
      };
      mutate((prev) => ({
        ...prev,
        relationships: [...prev.relationships, newRelationship],
      }));
    },
    [mutate],
  );

  const removeRelationship = useCallback((relationshipId: string) => {
    mutate((prev) => ({
      ...prev,
      relationships: prev.relationships.filter(
        (r) => r.id !== relationshipId,
      ),
    }));
  }, [mutate]);

  const updateTablePosition = useCallback(
    (tableId: string, position: { x: number; y: number }) => {
      // Skip history push if position hasn't actually changed (e.g., initial
      // mount where TableNode reports its current x,y with no delta).
      const currentTable = diagramRef.current.tables.find((t) => t.id === tableId);
      if (currentTable && currentTable.x === position.x && currentTable.y === position.y) {
        return;
      }
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, x: position.x, y: position.y } : t,
        ),
      }));
    },
    [mutate],
  );

  const addIndex = useCallback(
    (tableId: string, index: Omit<Index, 'id' | 'tableId'>) => {
      const newIndex: Index = createIndex(
        crypto.randomUUID(),
        tableId,
        index.name,
        index.columnIds,
      );
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? { ...t, indexes: [...t.indexes, newIndex] }
            : t,
        ),
      }));
    },
    [mutate],
  );

  const addUniqueConstraint = useCallback(
    (tableId: string, columnIds: string[], name?: string) => {
      const newConstraint: UniqueConstraint = createUniqueConstraint(
        crypto.randomUUID(),
        tableId,
        columnIds,
        name,
      );
      mutate((prev) => ({
        ...prev,
        uniqueConstraints: [...prev.uniqueConstraints, newConstraint],
      }));
    },
    [mutate],
  );

  const removeIndex = useCallback((tableId: string, indexId: string) => {
    mutate((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? { ...t, indexes: t.indexes.filter((i) => i.id !== indexId) }
          : t,
      ),
    }));
  }, [mutate]);

  const updateIndex = useCallback(
    (
      tableId: string,
      indexId: string,
      updates: Partial<Omit<Index, 'id'>>,
    ) => {
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? {
                ...t,
                indexes: t.indexes.map((i) =>
                  i.id === indexId ? { ...i, ...updates } : i,
                ),
              }
            : t,
        ),
      }));
    },
    [mutate],
  );

  const removeUniqueConstraint = useCallback((constraintId: string) => {
    mutate((prev) => ({
      ...prev,
      uniqueConstraints: prev.uniqueConstraints.filter(
        (uc) => uc.id !== constraintId,
      ),
    }));
  }, [mutate]);

  const updateUniqueConstraint = useCallback(
    (
      constraintId: string,
      updates: Partial<Omit<UniqueConstraint, 'id'>>,
    ) => {
      mutate((prev) => ({
        ...prev,
        uniqueConstraints: prev.uniqueConstraints.map((uc) =>
          uc.id === constraintId ? { ...uc, ...updates } : uc,
        ),
      }));
    },
    [mutate],
  );

  const addColumn = useCallback(
    (tableId: string, column: Omit<Column, 'id'>) => {
      const newColumn: Column = createColumn(
        crypto.randomUUID(),
        column.name,
        column.dataType,
        column.nullable,
        column.defaultValue,
        column.primaryKey,
      );
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? { ...t, columns: [...t.columns, newColumn] }
            : t,
        ),
      }));
    },
    [mutate],
  );

  const removeColumn = useCallback(
    (tableId: string, columnId: string) => {
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? {
                ...t,
                columns: t.columns.filter((c) => c.id !== columnId),
                indexes: t.indexes.filter((i) => !i.columnIds.includes(columnId)),
              }
            : t,
        ),
        uniqueConstraints: prev.uniqueConstraints.map((uc) =>
          uc.tableId === tableId
            ? {
                ...uc,
                columnIds: uc.columnIds.filter((cid) => cid !== columnId),
              }
            : uc,
        ),
      }));
    },
    [mutate],
  );

  const updateColumn = useCallback(
    (
      tableId: string,
      columnId: string,
      updates: Partial<Omit<Column, 'id'>>,
    ) => {
      mutate((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? {
                ...t,
                columns: t.columns.map((c) =>
                  c.id === columnId ? { ...c, ...updates } : c,
                ),
              }
            : t,
        ),
      }));
    },
    [mutate],
  );

  /* ---- FR-16: multi-select, align, auto-arrange ---- */

  const selectTable = useCallback(
    (tableId: string, multiSelect = false) => {
      setSelectedTableIds((prev) => {
        const next = new Set(prev);
        if (multiSelect) {
          if (next.has(tableId)) {
            next.delete(tableId);
          } else {
            next.add(tableId);
          }
        } else {
          next.clear();
          next.add(tableId);
        }
        return next;
      });
      // Keep the ref in sync so alignTables/autoArrangeTables can read
      // the latest selection within the same synchronous block (e.g. when
      // selectAllTables and alignTables are called in the same act()).
      if (!multiSelect) {
        selectedTableIdsRef.current = new Set([tableId]);
      } else if (selectedTableIdsRef.current.has(tableId)) {
        selectedTableIdsRef.current.delete(tableId);
      } else {
        selectedTableIdsRef.current.add(tableId);
      }
    },
    [],
  );

  const selectAllTables = useCallback(() => {
    setSelectedTableIds((prev) => {
      const next = new Set(prev);
      diagramRef.current.tables.forEach((table) => next.add(table.id));
      return next;
    });
    selectedTableIdsRef.current = new Set(
      diagramRef.current.tables.map((t) => t.id),
    );
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedTableIds(new Set());
    selectedTableIdsRef.current = new Set();
  }, []);

  const alignTables = useCallback(
    (alignment: Alignment) => {
      const selected = diagramRef.current.tables.filter((t) =>
        selectedTableIdsRef.current.has(t.id),
      );
      if (selected.length === 0) return;

      const xs = selected.map((t) => t.x);
      const ys = selected.map((t) => t.y);
      const widths = selected.map((t) => t.width);
      const heights = selected.map((t) => t.height);

      const minX = Math.min(...xs);
      const maxRight = Math.max(...xs.map((x, i) => x + widths[i]));
      const minY = Math.min(...ys);
      const maxBottom = Math.max(...ys.map((y, i) => y + heights[i]));
      const avgCenterX =
        xs.reduce((sum, x, i) => sum + x + widths[i] / 2, 0) / selected.length;
      const avgCenterY =
        ys.reduce((sum, y, i) => sum + y + heights[i] / 2, 0) / selected.length;

      mutate((prev: Diagram) => ({
        ...prev,
        tables: prev.tables.map((t: Table) => {
          if (!selectedTableIdsRef.current.has(t.id)) return t;
          const updates: Partial<Omit<Table, 'id'>> = {};
          switch (alignment) {
            case 'left':
              updates.x = minX;
              break;
            case 'right':
              updates.x = maxRight - t.width;
              break;
            case 'center':
              updates.x = avgCenterX - t.width / 2;
              break;
            case 'top':
              updates.y = minY;
              break;
            case 'bottom':
              updates.y = maxBottom - t.height;
              break;
            case 'middle':
              updates.y = avgCenterY - t.height / 2;
              break;
          }
          return { ...t, ...updates };
        }),
      }));
    },
    [mutate],
  );

  const autoArrangeTables = useCallback(() => {
    const selected = diagramRef.current.tables.filter((t) =>
      selectedTableIdsRef.current.has(t.id),
    );
    if (selected.length === 0) return;

    // Arrange selected tables in a grid, left-to-right, top-to-bottom.
    const cols = Math.ceil(Math.sqrt(selected.length));
    const colWidth = 260; // table width + gap
    const rowHeight = 160; // table height + gap
    const startX = 100;
    const startY = 100;

    mutate((prev: Diagram) => ({
      ...prev,
      tables: prev.tables.map((t: Table) => {
        if (!selectedTableIdsRef.current.has(t.id)) return t;
        const index = selected.findIndex((s) => s.id === t.id);
        const row = Math.floor(index / cols);
        const col = index % cols;
        return {
          ...t,
          x: startX + col * colWidth,
          y: startY + row * rowHeight,
        };
      }),
    }));
  }, [mutate]);

  return {
    diagram,
    isDirty,
    selectedTableIds,
    canUndo,
    canRedo,
    createNewDiagram,
    setDiagram: loadDiagram,
    markClean,
    undo,
    redo,
    addTable,
    removeTable,
    updateTable,
    addRelationship,
    removeRelationship,
    updateTablePosition,
    addIndex,
    removeIndex,
    updateIndex,
    addUniqueConstraint,
    removeUniqueConstraint,
    updateUniqueConstraint,
    addColumn,
    removeColumn,
    updateColumn,
    /* ---- FR-16: multi-select, align, auto-arrange ---- */
    selectTable,
    selectAllTables,
    clearSelection,
    alignTables,
    autoArrangeTables,
    restoredFromLocalStorage,
  };
}
