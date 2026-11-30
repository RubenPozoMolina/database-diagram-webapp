import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDiagram } from './useDiagram';
import type { Diagram } from '../types/diagram';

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
  });

  afterEach(() => {
    // Restore the original randomUUID if it was replaced.
    delete (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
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
});
