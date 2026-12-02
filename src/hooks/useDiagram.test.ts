import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDiagram, LOCAL_STORAGE_KEY } from './useDiagram';
import type { Diagram } from '../types/diagram';
import { serializeDiagram } from '../serialization/diagramSerializer';

function ensureRandomUUID(): void {
  const globalCrypto = globalThis as {
    crypto?: { randomUUID?: () => string };
  };
  if (!globalCrypto.crypto?.randomUUID) {
    let counter = 0;
    globalCrypto.crypto = { randomUUID: () => `test-uuid-${++counter}` };
  }
}

describe('useDiagram - undo/redo (FR-15)', () => {
  beforeEach(() => {
    ensureRandomUUID();
    localStorage.clear();
  });

  afterEach(() => {
    // Restore the original randomUUID if it was replaced.
    delete (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    localStorage.clear();
  });

  it('starts with undo and redo disabled', () => {
    const { result } = renderHook(() => useDiagram('Test'));
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('undo restores the previous diagram after adding a table', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    // Add a table.
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);

    // Undo: table should disappear.
    act(() => {
      result.current.undo();
    });

    expect(result.current.diagram.tables).toHaveLength(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);

    // Redo: table should come back.
    act(() => {
      result.current.redo();
    });

    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0]?.name).toBe('users');
    expect(result.current.canUndo).toBe(true);
    expect(result.current.canRedo).toBe(false);
  });

  it('undo restores the previous diagram after removing a table', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    // Add two tables.
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
      result.current.addTable({
        name: 'orders',
        x: 200,
        y: 200,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    expect(result.current.diagram.tables).toHaveLength(2);

    // Remove one table.
    const firstTableId = result.current.diagram.tables[0].id;
    act(() => {
      result.current.removeTable(firstTableId);
    });
    expect(result.current.diagram.tables).toHaveLength(1);

    // Undo: both tables should be back.
    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(2);
  });

  it('undo restores the previous diagram after updating a table', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.updateTable(tableId, { name: 'customers' });
    });
    expect(result.current.diagram.tables[0]?.name).toBe('customers');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.name).toBe('users');
  });

  it('undo restores the previous diagram after updating table position', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.updateTablePosition(tableId, { x: 500, y: 600 });
    });
    expect(result.current.diagram.tables[0]?.x).toBe(500);
    expect(result.current.diagram.tables[0]?.y).toBe(600);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.x).toBe(100);
    expect(result.current.diagram.tables[0]?.y).toBe(100);
  });

  it('undo restores the previous diagram after adding a relationship', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'id', dataType: 'integer', nullable: false, primaryKey: true }],
        indexes: [],
      });
      result.current.addTable({
        name: 'orders',
        x: 300,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-2', name: 'id', dataType: 'integer', nullable: false, primaryKey: true }, { id: 'col-3', name: 'user_id', dataType: 'integer', nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const usersId = result.current.diagram.tables[0].id;
    const ordersId = result.current.diagram.tables[1].id;

    act(() => {
      result.current.addRelationship({
        sourceTableId: ordersId,
        sourceColumnId: 'col-3',
        targetTableId: usersId,
        targetColumnId: 'col-1',
      });
    });
    expect(result.current.diagram.relationships).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.relationships).toHaveLength(0);
  });

  it('undo restores the previous diagram after adding a column', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addColumn(tableId, {
        name: 'email',
        dataType: 'varchar',
        length: 255,
        nullable: false,
        primaryKey: false,
      });
    });
    expect(result.current.diagram.tables[0]?.columns).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.columns).toHaveLength(0);
  });

  it('undo restores the previous diagram after removing a column', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;
    const columnId = result.current.diagram.tables[0].columns[0].id;

    expect(result.current.diagram.tables[0]?.columns).toHaveLength(1);

    act(() => {
      result.current.removeColumn(tableId, columnId);
    });
    expect(result.current.diagram.tables[0]?.columns).toHaveLength(0);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.columns).toHaveLength(1);
  });

  it('undo restores the previous diagram after updating a column', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;
    const columnId = result.current.diagram.tables[0].columns[0].id;

    act(() => {
      result.current.updateColumn(tableId, columnId, { dataType: 'text' });
    });
    expect(result.current.diagram.tables[0]?.columns[0]?.dataType).toBe('text');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.columns[0]?.dataType).toBe('varchar');
  });

  it('undo restores the previous diagram after adding a unique constraint', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [
          { id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false },
          { id: 'col-2', name: 'username', dataType: 'varchar', length: 100, nullable: false, primaryKey: false },
        ],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addUniqueConstraint(tableId, ['col-1', 'col-2'], 'uk_email_username');
    });
    expect(result.current.diagram.uniqueConstraints).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.uniqueConstraints).toHaveLength(0);
  });

  it('undo restores the previous diagram after removing a unique constraint', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addUniqueConstraint(tableId, ['col-1'], 'uk_email');
    });

    const constraintId = result.current.diagram.uniqueConstraints[0].id;

    act(() => {
      result.current.removeUniqueConstraint(constraintId);
    });
    expect(result.current.diagram.uniqueConstraints).toHaveLength(0);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.uniqueConstraints).toHaveLength(1);
  });

  it('undo restores the previous diagram after updating a unique constraint', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addUniqueConstraint(tableId, ['col-1'], 'uk_email');
    });

    const constraintId = result.current.diagram.uniqueConstraints[0].id;

    act(() => {
      result.current.updateUniqueConstraint(constraintId, { name: 'uk_email_updated' });
    });
    expect(result.current.diagram.uniqueConstraints[0]?.name).toBe('uk_email_updated');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.uniqueConstraints[0]?.name).toBe('uk_email');
  });

  it('undo restores the previous diagram after adding an index', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addIndex(tableId, { name: 'idx_email', columnIds: ['col-1'] });
    });
    expect(result.current.diagram.tables[0]?.indexes).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.indexes).toHaveLength(0);
  });

  it('undo restores the previous diagram after removing an index', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addIndex(tableId, { name: 'idx_email', columnIds: ['col-1'] });
    });

    const tableIdAfterIndex = result.current.diagram.tables[0].id;
    const indexId = result.current.diagram.tables[0].indexes[0].id;

    act(() => {
      result.current.removeIndex(tableIdAfterIndex, indexId);
    });
    expect(result.current.diagram.tables[0]?.indexes).toHaveLength(0);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.indexes).toHaveLength(1);
  });

  it('undo restores the previous diagram after updating an index', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [{ id: 'col-1', name: 'email', dataType: 'varchar', length: 255, nullable: false, primaryKey: false }],
        indexes: [],
      });
    });

    const tableId = result.current.diagram.tables[0].id;

    act(() => {
      result.current.addIndex(tableId, { name: 'idx_email', columnIds: ['col-1'] });
    });

    const tableIdAfterIndex = result.current.diagram.tables[0].id;
    const indexId = result.current.diagram.tables[0].indexes[0].id;

    act(() => {
      result.current.updateIndex(tableIdAfterIndex, indexId, { name: 'idx_email_updated' });
    });
    expect(result.current.diagram.tables[0]?.indexes[0]?.name).toBe('idx_email_updated');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0]?.indexes[0]?.name).toBe('idx_email');
  });

  it('multiple undos restore states in reverse order', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'first',
        x: 10,
        y: 10,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    act(() => {
      result.current.addTable({
        name: 'second',
        x: 50,
        y: 50,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    expect(result.current.diagram.tables).toHaveLength(2);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0]?.name).toBe('first');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);
  });

  it('redo after multiple undos restores states in forward order', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'first',
        x: 10,
        y: 10,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    act(() => {
      result.current.addTable({
        name: 'second',
        x: 50,
        y: 50,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    act(() => {
      result.current.undo();
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);

    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0]?.name).toBe('first');

    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(2);
    expect(result.current.diagram.tables[1]?.name).toBe('second');
  });

  it('adding a new edit after undo clears the redo stack', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    act(() => {
      result.current.undo();
    });
    expect(result.current.canRedo).toBe(true);

    // Add a new table after undo - this should clear the redo stack.
    act(() => {
      result.current.addTable({
        name: 'orders',
        x: 200,
        y: 200,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    expect(result.current.canRedo).toBe(false);
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0]?.name).toBe('orders');
  });

  it('undo is disabled when there is no history', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.undo();
    });

    expect(result.current.diagram.tables).toHaveLength(0);
    expect(result.current.canUndo).toBe(false);
  });

  it('redo is disabled when there is no future', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.redo();
    });

    expect(result.current.diagram.tables).toHaveLength(0);
    expect(result.current.canRedo).toBe(false);
  });

  it('createNewDiagram clears the history stacks', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.canUndo).toBe(true);

    act(() => {
      result.current.createNewDiagram('Fresh');
    });

    expect(result.current.diagram.name).toBe('Fresh');
    expect(result.current.diagram.tables).toHaveLength(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('setDiagram clears the history stacks', () => {
    ensureRandomUUID();
    const { result } = renderHook(() => useDiagram('Test'));

    act(() => {
      result.current.addTable({
        name: 'users',
        x: 100,
        y: 100,
        width: 240,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.canUndo).toBe(true);

    const freshDiagram: Diagram = {
      id: 'fresh-id',
      name: 'Fresh',
      tables: [],
      relationships: [],
      uniqueConstraints: [],
    };
    act(() => {
      result.current.setDiagram(freshDiagram);
    });

    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  /* ---- FR-16: multi-select, align, auto-arrange ---- */

  describe('multi-selection', () => {
    it('starts with an empty selection', () => {
      const { result } = renderHook(() => useDiagram());
      expect(result.current.selectedTableIds).toEqual(new Set());
    });

    it('selects a single table', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({
          name: 'users',
          x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [],
        });
      });
      const tableId = result.current.diagram.tables[0].id;
      act(() => {
        result.current.selectTable(tableId);
      });
      expect(result.current.selectedTableIds.has(tableId)).toBe(true);
    });

    it('selecting a new table replaces the previous selection (single select)', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'orders', x: 300, y: 0, width: 220, height: 120, columns: [], indexes: [] });
      });
      const userId = result.current.diagram.tables[0].id;
      const orderId = result.current.diagram.tables[1].id;
      act(() => {
        result.current.selectTable(userId);
        result.current.selectTable(orderId);
      });
      expect(result.current.selectedTableIds.has(userId)).toBe(false);
      expect(result.current.selectedTableIds.has(orderId)).toBe(true);
      expect(result.current.selectedTableIds.size).toBe(1);
    });

    it('multi-select adds to selection without replacing', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'orders', x: 300, y: 0, width: 220, height: 120, columns: [], indexes: [] });
      });
      const userId = result.current.diagram.tables[0].id;
      const orderId = result.current.diagram.tables[1].id;
      act(() => {
        result.current.selectTable(userId);
        result.current.selectTable(orderId, true);
      });
      expect(result.current.selectedTableIds.has(userId)).toBe(true);
      expect(result.current.selectedTableIds.has(orderId)).toBe(true);
      expect(result.current.selectedTableIds.size).toBe(2);
    });

    it('multi-select toggles a table off when already selected', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
      });
      const tableId = result.current.diagram.tables[0].id;
      act(() => {
        result.current.selectTable(tableId);
        result.current.selectTable(tableId, true);
      });
      expect(result.current.selectedTableIds.has(tableId)).toBe(false);
      expect(result.current.selectedTableIds.size).toBe(0);
    });

    it('selectAllTables selects all tables', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'orders', x: 300, y: 0, width: 220, height: 120, columns: [], indexes: [] });
      });
      act(() => {
        result.current.selectAllTables();
      });
      expect(result.current.selectedTableIds.size).toBe(2);
      expect(result.current.selectedTableIds.has(result.current.diagram.tables[0].id)).toBe(true);
      expect(result.current.selectedTableIds.has(result.current.diagram.tables[1].id)).toBe(true);
    });

    it('clearSelection empties the selection', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.selectAllTables();
      });
      act(() => {
        result.current.clearSelection();
      });
      expect(result.current.selectedTableIds.size).toBe(0);
    });
  });

  describe('alignTables', () => {
    function addThreeTables(result: ReturnType<typeof renderHook>['current']) {
      act(() => {
        result.current.addTable({ name: 'a', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'b', x: 300, y: 100, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'c', x: 150, y: 200, width: 220, height: 120, columns: [], indexes: [] });
      });
      return {
        a: result.current.diagram.tables[0].id,
        b: result.current.diagram.tables[1].id,
        c: result.current.diagram.tables[2].id,
      };
    }

    it('aligns selected tables to the left (min x)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, b, c } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(b, true);
        result.current.selectTable(c, true);
        result.current.alignTables('left');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tb = tables.find((t) => t.id === b)!;
      const tc = tables.find((t) => t.id === c)!;
      expect(ta.x).toBe(0);
      expect(tb.x).toBe(0);
      expect(tc.x).toBe(0);
    });

    it('aligns selected tables to the right (max right edge)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, b } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(b, true);
        result.current.alignTables('right');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tb = tables.find((t) => t.id === b)!;
      // b has x=300, width=220 => right edge at 520; a moves to 520-220=300
      expect(tb.x).toBe(300);
      expect(ta.x).toBe(300);
    });

    it('aligns selected tables to center (average center x)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, b } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(b, true);
        result.current.alignTables('center');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tb = tables.find((t) => t.id === b)!;
      // Both should have the same center x: (0+110 + 300+110) / 2 = 260 => x = 260-110 = 150
      expect(ta.x).toBeCloseTo(150);
      expect(tb.x).toBeCloseTo(150);
    });

    it('aligns selected tables to the top (min y)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, c } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(c, true);
        result.current.alignTables('top');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tc = tables.find((t) => t.id === c)!;
      expect(ta.y).toBe(0);
      expect(tc.y).toBe(0);
    });

    it('aligns selected tables to the bottom (max bottom edge)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, c } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(c, true);
        result.current.alignTables('bottom');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tc = tables.find((t) => t.id === c)!;
      // c has y=200, height=120 => bottom at 320; a moves to 320-120=200
      expect(tc.y).toBe(200);
      expect(ta.y).toBe(200);
    });

    it('aligns selected tables to middle (average center y)', () => {
      const { result } = renderHook(() => useDiagram());
      const { a, c } = addThreeTables(result);
      act(() => {
        result.current.selectTable(a);
        result.current.selectTable(c, true);
        result.current.alignTables('middle');
      });
      const tables = result.current.diagram.tables;
      const ta = tables.find((t) => t.id === a)!;
      const tc = tables.find((t) => t.id === c)!;
      // Average center y: (0+60 + 200+60) / 2 = 160 => y = 160-60 = 100
      expect(ta.y).toBeCloseTo(100);
      expect(tc.y).toBeCloseTo(100);
    });

    it('does nothing when no tables are selected', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 50, y: 50, width: 220, height: 120, columns: [], indexes: [] });
        result.current.alignTables('left');
      });
      const table = result.current.diagram.tables[0];
      expect(table.x).toBe(50);
      expect(table.y).toBe(50);
    });
  });

  describe('autoArrangeTables', () => {
    it('arranges selected tables in a grid', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'a', x: 0, y: 0, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'b', x: 300, y: 100, width: 220, height: 120, columns: [], indexes: [] });
        result.current.addTable({ name: 'c', x: 150, y: 200, width: 220, height: 120, columns: [], indexes: [] });
      });
      act(() => {
        result.current.selectAllTables();
        result.current.autoArrangeTables();
      });
      const tables = result.current.diagram.tables;
      // 3 tables, cols = ceil(sqrt(3)) = 2
      // Table 0: row 0, col 0 => x=100, y=100
      // Table 1: row 0, col 1 => x=360, y=100
      // Table 2: row 1, col 0 => x=100, y=260
      expect(tables[0].x).toBe(100);
      expect(tables[0].y).toBe(100);
      expect(tables[1].x).toBe(360);
      expect(tables[1].y).toBe(100);
      expect(tables[2].x).toBe(100);
      expect(tables[2].y).toBe(260);
    });

    it('does nothing when no tables are selected', () => {
      const { result } = renderHook(() => useDiagram());
      act(() => {
        result.current.addTable({ name: 'users', x: 50, y: 50, width: 220, height: 120, columns: [], indexes: [] });
        result.current.autoArrangeTables();
      });
      const table = result.current.diagram.tables[0];
      expect(table.x).toBe(50);
      expect(table.y).toBe(50);
    });
  });

  /* ---- FR-15: undo/redo tests ---- */

  it('starts with undo and redo disabled', () => {
    const { result } = renderHook(() => useDiagram());
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
  });

  it('undo restores the previous diagram after adding a table', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.canUndo).toBe(true);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(true);
  });

  it('undo restores the previous diagram after removing a table', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    const tableId = result.current.diagram.tables[0].id;
    act(() => {
      result.current.removeTable(tableId);
    });
    expect(result.current.diagram.tables).toHaveLength(0);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0].name).toBe('users');
  });

  it('undo restores the previous diagram after updating a table', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    const tableId = result.current.diagram.tables[0].id;
    act(() => {
      result.current.updateTable(tableId, { name: 'renamed' });
    });
    expect(result.current.diagram.tables[0].name).toBe('renamed');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0].name).toBe('users');
  });

  it('undo restores the previous diagram after updating table position', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    const tableId = result.current.diagram.tables[0].id;
    act(() => {
      result.current.updateTablePosition(tableId, { x: 100, y: 200 });
    });
    expect(result.current.diagram.tables[0].x).toBe(100);
    expect(result.current.diagram.tables[0].y).toBe(200);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables[0].x).toBe(0);
    expect(result.current.diagram.tables[0].y).toBe(0);
  });

  it('undo restores the previous diagram after adding a relationship', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
      result.current.addTable({
        name: 'orders',
        x: 300,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    const userId = result.current.diagram.tables[0].id;
    const orderId = result.current.diagram.tables[1].id;
    act(() => {
      result.current.addRelationship({
        sourceTableId: userId,
        targetTableId: orderId,
      });
    });
    expect(result.current.diagram.relationships).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.relationships).toHaveLength(0);
  });

  it('redo after undo brings back the undone change', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.diagram.tables).toHaveLength(1);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);

    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0].name).toBe('users');
    expect(result.current.canRedo).toBe(false);
  });

  it('multiple undos restore states in reverse order', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    const userId = result.current.diagram.tables[0].id;
    act(() => {
      result.current.addTable({
        name: 'orders',
        x: 300,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.diagram.tables).toHaveLength(2);

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0].name).toBe('users');

    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);
  });

  it('redo after multiple undos restores states in forward order', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    act(() => {
      result.current.addTable({
        name: 'orders',
        x: 300,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });

    act(() => {
      result.current.undo();
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);

    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0].name).toBe('users');

    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(2);
    expect(result.current.diagram.tables[1].name).toBe('orders');
  });

  it('adding a new edit after undo clears the redo stack', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.addTable({
        name: 'orders',
        x: 300,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.canRedo).toBe(false);
    expect(result.current.diagram.tables).toHaveLength(1);
    expect(result.current.diagram.tables[0].name).toBe('orders');
  });

  it('undo is disabled when there is no history', () => {
    const { result } = renderHook(() => useDiagram());
    expect(result.current.canUndo).toBe(false);
    act(() => {
      result.current.undo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);
  });

  it('redo is disabled when there is no future', () => {
    const { result } = renderHook(() => useDiagram());
    expect(result.current.canRedo).toBe(false);
    act(() => {
      result.current.redo();
    });
    expect(result.current.diagram.tables).toHaveLength(0);
  });

  it('createNewDiagram clears the history stacks', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.canUndo).toBe(true);
    act(() => {
      result.current.createNewDiagram('New');
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.diagram.tables).toHaveLength(0);
  });

  it('setDiagram clears the history stacks', () => {
    const { result } = renderHook(() => useDiagram());
    act(() => {
      result.current.addTable({
        name: 'users',
        x: 0,
        y: 0,
        width: 220,
        height: 120,
        columns: [],
        indexes: [],
      });
    });
    expect(result.current.canUndo).toBe(true);
    const fresh = {
      id: 'fresh-id',
      name: 'Fresh',
      tables: [],
      relationships: [],
      uniqueConstraints: [],
    };
    act(() => {
      result.current.setDiagram(fresh);
    });
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.diagram.name).toBe('Fresh');
  });

  /* ---- FR-51: localStorage restore ---- */

  function saveDiagramToLocalStorage(diagram: Diagram): void {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serializeDiagram(diagram)));
  }

  describe('localStorage restore (FR-51)', () => {
    beforeEach(() => {
      ensureRandomUUID();
      localStorage.clear();
    });

    afterEach(() => {
      localStorage.clear();
      delete (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    });

    it('starts with restoredFromLocalStorage false when localStorage is empty', () => {
      const { result } = renderHook(() => useDiagram());
      expect(result.current.restoredFromLocalStorage).toBe(false);
      expect(result.current.diagram.tables).toHaveLength(0);
    });

    it('restores the most recent diagram from localStorage on mount', () => {
      const savedDiagram: Diagram = {
        id: 'saved-diagram-id',
        name: 'Saved Diagram',
        tables: [
          {
            id: 'saved-table-id',
            name: 'users',
            x: 100,
            y: 100,
            width: 240,
            height: 120,
            columns: [],
            indexes: [],
          },
        ],
        relationships: [],
        uniqueConstraints: [],
      };
      saveDiagramToLocalStorage(savedDiagram);

      const { result } = renderHook(() => useDiagram());

      expect(result.current.restoredFromLocalStorage).toBe(true);
      expect(result.current.diagram.name).toBe('Saved Diagram');
      expect(result.current.diagram.tables).toHaveLength(1);
      expect(result.current.diagram.tables[0]?.name).toBe('users');
      expect(result.current.diagram.tables[0]?.x).toBe(100);
      expect(result.current.diagram.tables[0]?.y).toBe(100);
    });

    it('persists the diagram to localStorage when it changes', () => {
      const { result } = renderHook(() => useDiagram());

      act(() => {
        result.current.addTable({
          name: 'users',
          x: 100,
          y: 100,
          width: 240,
          height: 120,
          columns: [],
          indexes: [],
        });
      });

      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      expect(saved).toBeTruthy();
      const parsed = JSON.parse(saved!);
      expect(parsed.diagram.name).toBe('New Diagram');
      expect(parsed.diagram.tables).toHaveLength(1);
      expect(parsed.diagram.tables[0]?.name).toBe('users');
    });

    it('ignores invalid localStorage data and starts with an empty diagram', () => {
      localStorage.setItem(LOCAL_STORAGE_KEY, 'not-valid-json');

      const { result } = renderHook(() => useDiagram());

      expect(result.current.restoredFromLocalStorage).toBe(false);
      expect(result.current.diagram.tables).toHaveLength(0);
    });

    it('ignores valid JSON with an unsupported schema version', () => {
      localStorage.setItem(
        LOCAL_STORAGE_KEY,
        JSON.stringify({ version: '9.9.9', diagram: {} }),
      );

      const { result } = renderHook(() => useDiagram());

      expect(result.current.restoredFromLocalStorage).toBe(false);
      expect(result.current.diagram.tables).toHaveLength(0);
    });

    it('createNewDiagram clears localStorage and resets restored flag', () => {
      const savedDiagram: Diagram = {
        id: 'saved-diagram-id',
        name: 'Saved Diagram',
        tables: [],
        relationships: [],
        uniqueConstraints: [],
      };
      saveDiagramToLocalStorage(savedDiagram);

      const { result } = renderHook(() => useDiagram());
      expect(result.current.restoredFromLocalStorage).toBe(true);

      act(() => {
        result.current.createNewDiagram('Fresh');
      });

      // The persist effect re-saves the (empty) new diagram, but on the next
      // mount an empty saved diagram is not restored (no content), so
      // restoredFromLocalStorage stays false.
      expect(result.current.restoredFromLocalStorage).toBe(false);
      expect(result.current.diagram.name).toBe('Fresh');
      expect(result.current.diagram.tables).toHaveLength(0);
    });

    it('restores tables with columns and relationships from localStorage', () => {
      const savedDiagram: Diagram = {
        id: 'saved-diagram-id',
        name: 'Complex Diagram',
        tables: [
          {
            id: 'table-1',
            name: 'users',
            x: 100,
            y: 100,
            width: 240,
            height: 200,
            columns: [
              {
                id: 'col-1',
                name: 'id',
                dataType: 'serial',
                length: null,
                nullable: false,
                primaryKey: true,
              },
              {
                id: 'col-2',
                name: 'email',
                dataType: 'varchar',
                length: 255,
                nullable: false,
                primaryKey: false,
              },
            ],
            indexes: [],
          },
          {
            id: 'table-2',
            name: 'orders',
            x: 400,
            y: 100,
            width: 240,
            height: 200,
            columns: [
              {
                id: 'col-3',
                name: 'id',
                dataType: 'serial',
                length: null,
                nullable: false,
                primaryKey: true,
              },
            ],
            indexes: [],
          },
        ],
        relationships: [
          {
            id: 'rel-1',
            sourceTableId: 'table-2',
            sourceColumnId: 'col-3',
            targetTableId: 'table-1',
            targetColumnId: 'col-1',
          },
        ],
        uniqueConstraints: [],
      };
      saveDiagramToLocalStorage(savedDiagram);

      const { result } = renderHook(() => useDiagram());

      expect(result.current.restoredFromLocalStorage).toBe(true);
      expect(result.current.diagram.name).toBe('Complex Diagram');
      expect(result.current.diagram.tables).toHaveLength(2);
      expect(result.current.diagram.tables[0]?.columns).toHaveLength(2);
      expect(result.current.diagram.relationships).toHaveLength(1);
      expect(result.current.diagram.relationships[0]?.sourceTableId).toBe('table-2');
      expect(result.current.diagram.relationships[0]?.targetTableId).toBe('table-1');
    });
  });
});
