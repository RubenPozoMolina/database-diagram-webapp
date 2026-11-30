import { useCallback, useState } from 'react';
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

export type Alignment = 'left' | 'right' | 'center' | 'top' | 'bottom' | 'middle';

interface UseDiagramReturn {
  diagram: Diagram;
  isDirty: boolean;
  selectedTableIds: Set<string>;
  createNewDiagram: (name?: string) => void;
  setDiagram: (diagram: Diagram) => void;
  markClean: () => void;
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
}

export function useDiagram(initialName?: string): UseDiagramReturn {
  const [diagram, setDiagram] = useState<Diagram>(() =>
    createEmptyDiagram(initialName),
  );
  const [isDirty, setDirty] = useState(false);
  const [selectedTableIds, setSelectedTableIds] = useState<Set<string>>(
    new Set(),
  );

  const markDirty = useCallback(() => {
    setDirty(true);
  }, []);

  const markClean = useCallback(() => {
    setDirty(false);
  }, []);

  const createNewDiagram = useCallback((name?: string) => {
    setDiagram(createEmptyDiagram(name));
    setDirty(false);
  }, []);

  const loadDiagram = useCallback((next: Diagram) => {
    setDiagram(next);
    setDirty(false);
  }, []);

  const addTable = useCallback(
    (table: Omit<Table, 'id'>) => {
      const newTable: Table = { ...table, id: crypto.randomUUID() };
      setDiagram((prev) => ({
        ...prev,
        tables: [...prev.tables, newTable],
      }));
      markDirty();
    },
    [markDirty],
  );

  const updateTable = useCallback(
    (tableId: string, updates: Partial<Omit<Table, 'id'>>) => {
      setDiagram((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, ...updates } : t,
        ),
      }));
      markDirty();
    },
    [markDirty],
  );

  const removeTable = useCallback((tableId: string) => {
    setDiagram((prev) => {
      const tables = prev.tables.filter((t) => t.id !== tableId);
      const relationships = prev.relationships.filter(
        (r) => r.sourceTableId !== tableId && r.targetTableId !== tableId,
      );
      const uniqueConstraints = prev.uniqueConstraints.filter(
        (uc) => uc.tableId !== tableId,
      );
      return { ...prev, tables, relationships, uniqueConstraints };
    });
    markDirty();
  }, [markDirty]);

  const addRelationship = useCallback(
    (relationship: Omit<Relationship, 'id'>) => {
      const newRelationship: Relationship = {
        ...relationship,
        id: crypto.randomUUID(),
      };
      setDiagram((prev) => ({
        ...prev,
        relationships: [...prev.relationships, newRelationship],
      }));
      markDirty();
    },
    [markDirty],
  );

  const removeRelationship = useCallback((relationshipId: string) => {
    setDiagram((prev) => ({
      ...prev,
      relationships: prev.relationships.filter((r) => r.id !== relationshipId),
    }));
    markDirty();
  }, [markDirty]);

  const updateTablePosition = useCallback(
    (tableId: string, position: { x: number; y: number }) => {
      setDiagram((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId ? { ...t, x: position.x, y: position.y } : t,
        ),
      }));
      markDirty();
    },
    [markDirty],
  );

  const addIndex = useCallback(
    (tableId: string, index: Omit<Index, 'id' | 'tableId'>) => {
      const newIndex: Index = createIndex(
        crypto.randomUUID(),
        tableId,
        index.name,
        index.columnIds,
      );
      setDiagram((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? { ...t, indexes: [...t.indexes, newIndex] }
            : t,
        ),
      }));
      markDirty();
    },
    [markDirty],
  );

  const addUniqueConstraint = useCallback(
    (tableId: string, columnIds: string[], name?: string) => {
      const newConstraint: UniqueConstraint = createUniqueConstraint(
        crypto.randomUUID(),
        tableId,
        columnIds,
        name,
      );
      setDiagram((prev) => ({
        ...prev,
        uniqueConstraints: [...prev.uniqueConstraints, newConstraint],
      }));
      markDirty();
    },
    [markDirty],
  );

  const removeIndex = useCallback((tableId: string, indexId: string) => {
    setDiagram((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? { ...t, indexes: t.indexes.filter((i) => i.id !== indexId) }
          : t,
      ),
    }));
    markDirty();
  }, [markDirty]);

  const updateIndex = useCallback(
    (
      tableId: string,
      indexId: string,
      updates: Partial<Omit<Index, 'id'>>,
    ) => {
      setDiagram((prev) => ({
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
      markDirty();
    },
    [markDirty],
  );

  const removeUniqueConstraint = useCallback((constraintId: string) => {
    setDiagram((prev) => ({
      ...prev,
      uniqueConstraints: prev.uniqueConstraints.filter(
        (uc) => uc.id !== constraintId,
      ),
    }));
    markDirty();
  }, [markDirty]);

  const updateUniqueConstraint = useCallback(
    (
      constraintId: string,
      updates: Partial<Omit<UniqueConstraint, 'id'>>,
    ) => {
      setDiagram((prev) => ({
        ...prev,
        uniqueConstraints: prev.uniqueConstraints.map((uc) =>
          uc.id === constraintId ? { ...uc, ...updates } : uc,
        ),
      }));
      markDirty();
    },
    [markDirty],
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
      setDiagram((prev) => ({
        ...prev,
        tables: prev.tables.map((t) =>
          t.id === tableId
            ? { ...t, columns: [...t.columns, newColumn] }
            : t,
        ),
      }));
      markDirty();
    },
    [markDirty],
  );

  const removeColumn = useCallback(
    (tableId: string, columnId: string) => {
      setDiagram((prev) => ({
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
      markDirty();
    },
    [markDirty],
  );

  const updateColumn = useCallback(
    (
      tableId: string,
      columnId: string,
      updates: Partial<Omit<Column, 'id'>>,
    ) => {
      setDiagram((prev) => ({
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
      markDirty();
    },
    [markDirty],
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
    },
    [],
  );

  const selectAllTables = useCallback(() => {
    setSelectedTableIds((prev) => {
      const next = new Set(prev);
      diagram.tables.forEach((table) => next.add(table.id));
      return next;
    });
  }, [diagram.tables]);

  const clearSelection = useCallback(() => {
    setSelectedTableIds(new Set());
  }, []);

  const alignTables = useCallback(
    (alignment: Alignment) => {
      const selected = diagram.tables.filter((t) => selectedTableIds.has(t.id));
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

      setDiagram((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => {
          if (!selectedTableIds.has(t.id)) return t;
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
      markDirty();
    },
    [diagram.tables, selectedTableIds, markDirty],
  );

  const autoArrangeTables = useCallback(() => {
    const selected = diagram.tables.filter((t) => selectedTableIds.has(t.id));
    if (selected.length === 0) return;

    // Arrange selected tables in a grid, left-to-right, top-to-bottom.
    const cols = Math.ceil(Math.sqrt(selected.length));
    const colWidth = 260; // table width + gap
    const rowHeight = 160; // table height + gap
    const startX = 100;
    const startY = 100;

    setDiagram((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (!selectedTableIds.has(t.id)) return t;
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
    markDirty();
  }, [diagram.tables, selectedTableIds, markDirty]);

  return {
    diagram,
    isDirty,
    createNewDiagram,
    setDiagram: loadDiagram,
    markClean,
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
    selectedTableIds,
    selectTable,
    selectAllTables,
    clearSelection,
    alignTables,
    autoArrangeTables,
  };
}
