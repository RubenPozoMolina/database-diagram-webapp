import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from '../App';
import * as connectionApi from '../connection/connectionApi';
import * as ddlApi from '../connection/ddlApi';

const TEST_CONFIG = {
  host: 'localhost',
  port: 5432,
  database: 'app_test',
  user: 'postgres',
  password: 'secret',
  schema: 'public',
};

function ensureRandomUUID(): void {
  const globalCrypto = globalThis as {
    crypto?: { randomUUID?: () => string };
  };
  if (!globalCrypto.crypto?.randomUUID) {
    globalCrypto.crypto = { randomUUID: () => 'test-table-uuid' };
  }
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  it('displays the New Diagram button', () => {
    render(<App />);
    expect(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    ).toBeInTheDocument();
  });

  it('displays an Add Table button', () => {
    render(<App />);
    expect(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    ).toBeInTheDocument();
  });

  it('shows an empty canvas on load', () => {
    render(<App />);
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });

  it('clears and resets canvas when New Diagram is clicked', () => {
    render(<App />);
    const newDiagramButton = screen.getByRole('button', {
      name: /Create a new empty diagram/i,
    });
    fireEvent.click(newDiagramButton);
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });

  it('opens the Add Table modal when Add Table is clicked', () => {
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    expect(screen.getByLabelText('Table name')).toBeInTheDocument();
    expect(screen.getByText('Columns')).toBeInTheDocument();
  });

  it('adds a table to the canvas when the Add Table form is submitted', () => {
    ensureRandomUUID();
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    const nameInput = screen.getByLabelText('Table name');
    fireEvent.change(nameInput, { target: { value: 'users' } });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.queryByText(/Empty diagram canvas/i)).not.toBeInTheDocument();
    expect(screen.getByText('users')).toBeInTheDocument();
  });

  it('adds columns to the created table on the canvas', () => {
    ensureRandomUUID();
    render(<App />);
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'orders' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add column/i }));
    fireEvent.change(screen.getAllByPlaceholderText('Column name')[0], {
      target: { value: 'order_id' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('orders')).toBeInTheDocument();
    expect(screen.getByText(/order_id: text/)).toBeInTheDocument();
  });
});

describe('App - undo/redo (FR-15)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function ensureRandomUUID(): void {
    const globalCrypto = globalThis as {
      crypto?: { randomUUID?: () => string };
    };
    if (!globalCrypto.crypto?.randomUUID) {
      globalCrypto.crypto = { randomUUID: () => 'test-table-uuid' };
    }
  }

  it('displays Undo and Redo buttons in the toolbar', () => {
    ensureRandomUUID();
    render(<App />);
    expect(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Redo last undone operation/i }),
    ).toBeInTheDocument();
  });

  it('Undo button is disabled initially', () => {
    ensureRandomUUID();
    render(<App />);
    const undoButton = screen.getByRole('button', {
      name: /Undo last editing operation/i,
    });
    expect(undoButton).toBeDisabled();
  });

  it('Redo button is disabled initially', () => {
    ensureRandomUUID();
    render(<App />);
    const redoButton = screen.getByRole('button', {
      name: /Redo last undone operation/i,
    });
    expect(redoButton).toBeDisabled();
  });

  it('undo removes the last added table', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    ).not.toBeDisabled();

    // Undo should remove the table.
    fireEvent.click(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    );
    expect(screen.queryByText('users')).not.toBeInTheDocument();
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });

  it('redo brings back the undone table', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Undo then Redo.
    fireEvent.click(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    );
    expect(screen.queryByText('users')).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Redo last undone operation/i }),
    );
    expect(screen.getByText('users')).toBeInTheDocument();
  });

  it('Undo button becomes enabled after adding a table', () => {
    ensureRandomUUID();
    render(<App />);

    const undoButton = screen.getByRole('button', {
      name: /Undo last editing operation/i,
    });
    expect(undoButton).toBeDisabled();

    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));

    expect(undoButton).not.toBeDisabled();
  });

  it('Redo button becomes enabled after undo', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));

    // Undo enables Redo.
    fireEvent.click(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    );
    const redoButton = screen.getByRole('button', {
      name: /Redo last undone operation/i,
    });
    expect(redoButton).not.toBeDisabled();
  });

  it('adding a new table after undo clears the redo stack', () => {
    ensureRandomUUID();
    render(<App />);

    // Add first table.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Undo.
    fireEvent.click(
      screen.getByRole('button', { name: /Undo last editing operation/i }),
    );
    expect(screen.queryByText('users')).not.toBeInTheDocument();

    // Redo should be enabled.
    expect(
      screen.getByRole('button', { name: /Redo last undone operation/i }),
    ).not.toBeDisabled();

    // Add a new table - should clear the redo stack.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'orders' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('orders')).toBeInTheDocument();

    // Redo should now be disabled (stack cleared by new edit).
    const redoButton = screen.getByRole('button', {
      name: /Redo last undone operation/i,
    });
    expect(redoButton).toBeDisabled();
  });
});

describe('App - unsaved changes guard (TASK-074)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function ensureRandomUUID(): void {
    const globalCrypto = globalThis as {
      crypto?: { randomUUID?: () => string };
    };
    if (!globalCrypto.crypto?.randomUUID) {
      globalCrypto.crypto = { randomUUID: () => 'test-table-uuid' };
    }
  }

  it('shows confirmation dialog when New Diagram is clicked with unsaved changes', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));

    // Diagram is now dirty. Click New Diagram.
    fireEvent.click(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    );

    // Confirmation dialog should appear.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/You have unsaved changes/i)).toBeInTheDocument();
    expect(screen.getByText(/1 table/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Confirm and discard changes/i }),
    ).toBeInTheDocument();
  });

  it('does not show confirmation dialog when New Diagram is clicked with no changes', () => {
    render(<App />);

    fireEvent.click(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    );

    // No dialog should appear; canvas stays empty.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });

  it('creates a new diagram after confirming discard', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Click New Diagram -> dialog appears.
    fireEvent.click(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Confirm discard.
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm and discard changes/i }),
    );

    // Dialog closes and canvas is empty again.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });

  it('keeps the diagram when canceling new diagram confirmation', () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Click New Diagram -> dialog appears.
    fireEvent.click(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Cancel.
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // Dialog closes and diagram is still there.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('users')).toBeInTheDocument();
  });

  it('shows confirmation dialog when importing with unsaved changes', async () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Trigger import via file input.
    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const validJson = JSON.stringify({
      version: '1.0.0',
      diagram: {
        id: 'imported-id',
        name: 'Imported',
        tables: [],
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    });
    const blob = new Blob([validJson], { type: 'application/json' });
    Object.defineProperty(blob, 'name', { value: 'diagram.json', configurable: true });
    Object.defineProperty(input, 'files', { value: [blob] });
    fireEvent.change(input);

    // Confirmation dialog should appear instead of importing (FileReader is async).
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    expect(screen.getByText(/You have unsaved changes/i)).toBeInTheDocument();
    // Diagram should still show the users table (not replaced).
    expect(screen.getByText('users')).toBeInTheDocument();
  });

  it('imports after confirming discard', async () => {
    ensureRandomUUID();
    render(<App />);

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Trigger import via file input.
    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    const validJson = JSON.stringify({
      version: '1.0.0',
      diagram: {
        id: 'imported-id',
        name: 'Imported Diagram',
        tables: [
          {
            id: 'tbl-1',
            name: 'imported_table',
            x: 100,
            y: 100,
            width: 240,
            height: 200,
            columns: [],
            indexes: [],
          },
        ],
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    });
    const blob = new Blob([validJson], { type: 'application/json' });
    Object.defineProperty(blob, 'name', { value: 'diagram.json', configurable: true });
    Object.defineProperty(input, 'files', { value: [blob] });
    fireEvent.change(input);

    // Confirmation dialog should appear (FileReader is async).
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());

    // Confirm discard and import.
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm and discard changes/i }),
    );

    // Imported diagram replaces the old one.
    expect(screen.queryByText('users')).not.toBeInTheDocument();
    expect(screen.getByText('imported_table')).toBeInTheDocument();
    expect(screen.getByText(/Imported Diagram/i)).toBeInTheDocument();
  });

  it('clears dirty state after export', () => {
    ensureRandomUUID();
    render(<App />);

    // jsdom does not implement URL.createObjectURL; stub it so the export flow
    // can complete and call onComplete (markClean).
    // @ts-expect-error jsdom lacks URL.createObjectURL / revokeObjectURL
    URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    // @ts-expect-error jsdom lacks URL.createObjectURL / revokeObjectURL
    URL.revokeObjectURL = vi.fn();

    // Add a table to make the diagram dirty.
    fireEvent.click(
      screen.getByRole('button', { name: /Add a new table to the canvas/i }),
    );
    fireEvent.change(screen.getByLabelText('Table name'), {
      target: { value: 'users' },
    });
    fireEvent.click(screen.getByRole('button', { name: /create table/i }));
    expect(screen.getByText('users')).toBeInTheDocument();

    // Click Export to JSON - should trigger download and clear dirty state.
    fireEvent.click(
      screen.getByRole('button', { name: /export diagram to json/i }),
    );

    // After export, clicking New Diagram should NOT show confirmation dialog
    // because dirty state was cleared.
    fireEvent.click(
      screen.getByRole('button', { name: /Create a new empty diagram/i }),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Empty diagram canvas/i)).toBeInTheDocument();
  });
});

describe('App - apply-schema flow', () => {
  let submitConnectionMock: ReturnType<typeof vi.fn>;
  let applyDdlMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    ensureRandomUUID();
    localStorage.clear();

    submitConnectionMock = vi.fn().mockResolvedValue({
      success: true,
      message: 'Connection established',
    });
    vi.spyOn(connectionApi, 'submitConnection').mockImplementation(
      submitConnectionMock,
    );

    applyDdlMock = vi.fn().mockResolvedValue({
      success: true,
      message: 'Schema applied successfully',
      ddlPreview: 'CREATE TABLE "test" ("id" SERIAL PRIMARY KEY);',
    });
    vi.spyOn(ddlApi, 'applyDDL').mockImplementation(applyDdlMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function connectViaForm(): Promise<void> {
    // The ConnectionForm is created imperatively in a useEffect; wait for it.
    await waitFor(() => {
      expect(screen.getByLabelText(/^Host$/i)).toBeInTheDocument();
    });

    // Fill in connection form fields directly (ConnectionForm reads DOM values).
    const hostInput = document.getElementById('conn-host') as HTMLInputElement;
    const portInput = document.getElementById('conn-port') as HTMLInputElement;
    const databaseInput = document.getElementById(
      'conn-database',
    ) as HTMLInputElement;
    const userInput = document.getElementById('conn-user') as HTMLInputElement;
    const passwordInput = document.getElementById(
      'conn-password',
    ) as HTMLInputElement;

    hostInput.value = TEST_CONFIG.host;
    portInput.value = String(TEST_CONFIG.port);
    databaseInput.value = TEST_CONFIG.database;
    userInput.value = TEST_CONFIG.user;
    passwordInput.value = TEST_CONFIG.password;
    const schemaInput = document.getElementById('conn-schema') as HTMLInputElement;
    schemaInput.value = TEST_CONFIG.schema;

    [hostInput, portInput, databaseInput, userInput, passwordInput, schemaInput].forEach(
      (input) => {
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
    );

    // Dispatch submit event on the connection form (jsdom does not auto-submit on button click).
    const form = document.querySelector(
      '.connection-form',
    ) as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { cancelable: true }));

    await waitFor(() => {
      expect(screen.getByText(/connection established/i)).toBeInTheDocument();
    });
  }

  it('shows Export to PostgreSQL button only when connected', () => {
    render(<App />);
    // Not connected yet: button should not be visible.
    expect(
      screen.queryByRole('button', { name: /export diagram to postgresql/i }),
    ).not.toBeInTheDocument();
  });

  it('calls apply-schema endpoint after user confirmation and shows success', async () => {
    render(<App />);
    await connectViaForm();

    // Export to PostgreSQL button is now visible (may need a render cycle).
    const exportButton = await screen.findByRole('button', {
      name: /export diagram to postgresql/i,
    });
    fireEvent.click(exportButton);

    // DdlPreview modal opens and shows generated DDL.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/review ddl before execution/i)).toBeInTheDocument();

    // Execute DDL is disabled until confirmation is checked.
    const executeButton = screen.getByRole('button', { name: /execute ddl/i });
    expect(executeButton).toBeDisabled();

    // Check the confirmation checkbox.
    const checkbox = screen.getByLabelText(
      /i confirm i want to execute this ddl on the database/i,
    );
    fireEvent.click(checkbox);
    expect(executeButton).not.toBeDisabled();

    // Click Execute DDL.
    fireEvent.click(executeButton);

    // applyDDL was called with confirm=true.
    await waitFor(() => {
      expect(applyDdlMock).toHaveBeenCalledWith(
        expect.any(String),
        TEST_CONFIG,
        true,
        '/api/apply-schema',
      );
    });

    // Success message is displayed at the App level.
    await waitFor(() => {
      expect(screen.getByText('Schema applied successfully')).toBeInTheDocument();
    });
  });

  it('shows descriptive error when DDL execution fails', async () => {
    applyDdlMock.mockResolvedValueOnce({
      success: false,
      message: 'DROP not allowed',
      ddlPreview: 'DROP TABLE test;',
    });

    render(<App />);
    await connectViaForm();

    const exportButton = await screen.findByRole('button', {
      name: /export diagram to postgresql/i,
    });
    fireEvent.click(exportButton);

    const checkbox = screen.getByLabelText(
      /i confirm i want to execute this ddl on the database/i,
    );
    fireEvent.click(checkbox);

    fireEvent.click(screen.getByRole('button', { name: /execute ddl/i }));

    // Error message is displayed at the App level.
    await waitFor(() => {
      expect(screen.getByText('DROP not allowed')).toBeInTheDocument();
    });
  });

  it('does not call applyDDL without confirmation', async () => {
    render(<App />);
    await connectViaForm();

    const exportButton = await screen.findByRole('button', {
      name: /export diagram to postgresql/i,
    });
    fireEvent.click(exportButton);

    fireEvent.click(screen.getByRole('button', { name: /execute ddl/i }));

    expect(applyDdlMock).not.toHaveBeenCalled();
  });

  it('submits connection config to backend when connecting', async () => {
    render(<App />);
    await connectViaForm();

    expect(submitConnectionMock).toHaveBeenCalledTimes(1);
    expect(submitConnectionMock).toHaveBeenCalledWith(TEST_CONFIG);
  });
});
