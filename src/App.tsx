import { useCallback, useEffect, useRef, useState } from 'react';
import { useDiagram } from './hooks/useDiagram';
import { useConnection } from './hooks/useConnection';
import { DiagramCanvas } from './components/DiagramCanvas';
import { ExportButton } from './components/ExportButton';
import { ImportButton } from './components/ImportButton';
import { SchemaImportSelector } from './components/SchemaImportSelector';
import { DdlPreview } from './components/DdlPreview';
import { ConnectionForm } from './connection/ConnectionForm';
import { CreateTableModal } from './components/CreateTableModal';
import { CreateRelationshipModal } from './components/CreateRelationshipModal';
import { UnsavedChangesDialog } from './components/UnsavedChangesDialog';
import type { Column, Diagram, Table, UniqueConstraint } from './types/diagram';
import type { ConnectionConfig, ConnectionResult } from './types';
import { deserializeJson, DiagramImportError } from './serialization/diagramDeserializer';
import { MAX_IMPORT_FILE_SIZE, maxImportFileSizeDescription } from './config/fileSizeLimit';

const CANVAS_WIDTH = 1200;
const CANVAS_HEIGHT = 800;
const TABLE_DEFAULT_WIDTH = 240;

export function App() {
  const {
    diagram,
    createNewDiagram,
    setDiagram,
    isDirty,
    canUndo,
    canRedo,
    markClean,
    undo,
    redo,
    addTable,
    addRelationship,
    addUniqueConstraint,
    updateTable,
    updateTablePosition,
    removeTable,
    removeRelationship,
    addColumn,
    removeColumn,
    updateColumn,
    removeUniqueConstraint,
    updateUniqueConstraint,
    selectTable,
    selectAllTables,
    clearSelection,
    alignTables,
    autoArrangeTables,
    selectedTableIds,
    restoredFromLocalStorage,
  } = useDiagram();

  const {
    status,
    isConnected,
    config,
    error,
    connect,
    disconnect,
    clearMessage,
    profiles,
    saveProfile,
    deleteProfile,
    applyProfile,
  } = useConnection();

  const connectionFormRef = useRef<HTMLDivElement | null>(null);
  const connectionFormRefInstance = useRef<ConnectionForm | null>(null);
  const [isAddTableModalOpen, setIsAddTableModalOpen] = useState(false);
  const [isAddRelationshipModalOpen, setIsAddRelationshipModalOpen] = useState(false);
  const [columnPositions, setColumnPositions] = useState<
    Map<string, Map<string, { x: number; y: number }>>
  >(new Map());
  const [importError, setImportErrorState] = useState<string | null>(null);

  const [isUnsavedDialogOpen, setIsUnsavedDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<'new-diagram' | 'import' | null>(null);
  const [pendingImportDiagram, setPendingImportDiagram] = useState<Diagram | null>(null);
  const [isRestoredNoticeDismissed, setIsRestoredNoticeDismissed] = useState(false);

  const handleImportError = useCallback((message: string) => {
    setImportErrorState(message);
  }, []);

  const [isDdlPreviewOpen, setIsDdlPreviewOpen] = useState(false);
  const [ddlApplyMessage, setDdlApplyMessage] = useState<string | null>(null);
  const [ddlApplyError, setDdlApplyError] = useState<string | null>(null);

  // Keyboard shortcuts: Ctrl+Z / Cmd+Z for undo, Ctrl+Y / Cmd+Shift+Z for redo.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modifier = isMac ? event.metaKey : event.ctrlKey;
      if (!modifier) return;
      if (event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      }
      if ((event.key === 'y' && !event.shiftKey) ||
          (event.key === 'z' && event.shiftKey)) {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const handleConnect = useCallback(
    async (
      connectionConfig: ConnectionConfig,
    ): Promise<ConnectionResult> => {
      return connect(connectionConfig);
    },
    [connect],
  );

  useEffect(() => {
    const container = connectionFormRef.current;
    if (!container) return;

    const form = new ConnectionForm({
      container,
      submitConnection: handleConnect,
      profiles,
      onSaveProfile: (connectionConfig, name) => {
        saveProfile(connectionConfig, name);
      },
      onLoadProfile: (id) => {
        const profileConfig = applyProfile(id);
        if (profileConfig && connectionFormRefInstance.current) {
          connectionFormRefInstance.current.applyProfileToForm(id);
        }
      },
      onDeleteProfile: (id) => {
        deleteProfile(id);
      },
    });
    connectionFormRefInstance.current = form;

    return () => {
      form.destroy();
      connectionFormRefInstance.current = null;
    };
  }, [handleConnect, profiles, saveProfile, deleteProfile, applyProfile]);

  const handleNewDiagram = () => {
    if (isDirty) {
      setPendingAction('new-diagram');
      setIsUnsavedDialogOpen(true);
      return;
    }
    createNewDiagram();
    setImportErrorState(null);
  };

  const confirmDiscard = () => {
    setIsUnsavedDialogOpen(false);
    const action = pendingAction;
    const importDiagram = pendingImportDiagram;
    setPendingAction(null);
    setPendingImportDiagram(null);
    if (action === 'new-diagram') {
      createNewDiagram();
      setImportErrorState(null);
    } else if (action === 'import' && importDiagram) {
      setDiagram(importDiagram);
      setImportErrorState(null);
    }
  };

  const handleImport = (importedDiagram: Diagram) => {
    if (isDirty) {
      setPendingAction('import');
      setPendingImportDiagram(importedDiagram);
      setIsUnsavedDialogOpen(true);
      return;
    }
    setDiagram(importedDiagram);
    setImportErrorState(null);
  };

  const handleDrop = useCallback(
    (file: File) => {
      if (!file.name.toLowerCase().endsWith('.json')) {
        setImportErrorState('Please drop a JSON file.');
        return;
      }

      if (file.size > MAX_IMPORT_FILE_SIZE) {
        setImportErrorState(
          `File is too large: ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum import size is ${maxImportFileSizeDescription()}.`,
        );
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = reader.result as string;
          const parsed = JSON.parse(text);
          const diagram = deserializeJson(parsed);
          handleImport(diagram);
        } catch (err) {
          if (err instanceof SyntaxError) {
            setImportErrorState(
              'Invalid JSON file: could not parse the file contents.',
            );
          } else if (err instanceof DiagramImportError) {
            setImportErrorState(err.message);
          } else {
            setImportErrorState(
              'An unexpected error occurred while importing the diagram.',
            );
          }
        }
      };
      reader.onerror = () => {
        setImportErrorState('Failed to read the dropped file.');
      };
      reader.readAsText(file);
    },
    [handleImport],
  );

  const handleTablePositionUpdate = useCallback(
    (id: string, x: number, y: number) => {
      updateTablePosition(id, { x, y });
    },
    [updateTablePosition],
  );

  const handleTableSelect = useCallback(
    (tableId: string) => {
      selectTable(tableId);
    },
    [selectTable],
  );

  const handleCanvasClick = useCallback(() => {
    clearSelection();
  }, [clearSelection]);

  const handleColumnPositionUpdate = useCallback(
    (tableId: string, positions: Map<string, { x: number; y: number }>) => {
      setColumnPositions((prev) => {
        const next = new Map(prev);
        next.set(tableId, positions);
        return next;
      });
    },
    [],
  );

  const handleAddTable = () => {
    setIsAddTableModalOpen(true);
  };

  const handleCreateTable = (table: {
    name: string;
    columns: Column[];
    uniqueConstraints: UniqueConstraint[];
  }) => {
    const offset = diagram.tables.length * 30;
    addTable({
      name: table.name,
      x: 100 + offset,
      y: 100 + offset,
      width: TABLE_DEFAULT_WIDTH,
      height: Math.max(120, 48 + table.columns.length * 26),
      columns: table.columns,
      indexes: [],
    });
    const newTable = diagram.tables.find((t) => t.name === table.name);
    if (newTable) {
      table.uniqueConstraints.forEach((uc) => {
        addUniqueConstraint(newTable.id, uc.columnIds, uc.name);
      });
    }
    setIsAddTableModalOpen(false);
  };

  const handleAddRelationship = () => {
    setIsAddRelationshipModalOpen(true);
  };

  const handleCreateRelationship = (relationship: {
    sourceTableId: string;
    sourceColumnId: string;
    targetTableId: string;
    targetColumnId: string;
  }) => {
    addRelationship({
      sourceTableId: relationship.sourceTableId,
      sourceColumnId: relationship.sourceColumnId,
      targetTableId: relationship.targetTableId,
      targetColumnId: relationship.targetColumnId,
    });
    setIsAddRelationshipModalOpen(false);
  };

  const handleTableUpdate = (
    id: string,
    updates: Partial<Omit<Table, 'id'>>,
  ) => {
    updateTable(id, updates);
  };

  const handleDeleteTable = useCallback((tableId: string) => {
    removeTable(tableId);
  }, [removeTable]);

  const handleDeleteRelationship = useCallback(
    (relationshipId: string) => {
      removeRelationship(relationshipId);
    },
    [removeRelationship],
  );

  const handleAddColumn = useCallback(
    (tableId: string, column: Omit<Column, 'id'>) => {
      addColumn(tableId, column);
    },
    [addColumn],
  );

  const handleRemoveColumn = useCallback(
    (tableId: string, columnId: string) => {
      removeColumn(tableId, columnId);
    },
    [removeColumn],
  );

  const handleUpdateColumn = useCallback(
    (
      tableId: string,
      columnId: string,
      updates: Partial<Omit<Column, 'id'>>,
    ) => {
      updateColumn(tableId, columnId, updates);
    },
    [updateColumn],
  );

  const handleAddUniqueConstraint = useCallback(
    (tableId: string, columnIds: string[], name?: string) => {
      addUniqueConstraint(tableId, columnIds, name);
    },
    [addUniqueConstraint],
  );

  const handleRemoveUniqueConstraint = useCallback(
    (constraintId: string) => {
      removeUniqueConstraint(constraintId);
    },
    [removeUniqueConstraint],
  );

  const handleUpdateUniqueConstraint = useCallback(
    (constraintId: string, updates: Partial<Omit<UniqueConstraint, 'id'>>) => {
      updateUniqueConstraint(constraintId, updates);
    },
    [updateUniqueConstraint],
  );


  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty]);

  // E2E test hook: allows tests to trigger JSON import via a custom event,
  // since programmatic DragEvent dataTransfer does not reach React's
  // synthetic onDrop handler in headless browser environments.
  useEffect(() => {
    const handleTestImport = (event: Event) => {
      const customEvent = event as CustomEvent<{ diagramJson: string }>;
      if (!customEvent.detail?.diagramJson) return;
      try {
        const parsed = JSON.parse(customEvent.detail.diagramJson);
        const diagram = deserializeJson(parsed);
        setDiagram(diagram);
        setImportErrorState(null);
      } catch (err) {
        setImportErrorState(
          err instanceof DiagramImportError
            ? err.message
            : 'Import failed: invalid diagram file.',
        );
      }
    };
    window.addEventListener('test-import-diagram', handleTestImport);
    return () => {
      window.removeEventListener('test-import-diagram', handleTestImport);
    };
  }, [setDiagram, setImportErrorState]);

  // FR-15: Undo/Redo keyboard shortcuts (Ctrl+Z / Cmd+Z, Ctrl+Y / Cmd+Shift+Z)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMac = navigator.platform.includes('Mac');
      const ctrlOrCmd = isMac ? event.metaKey : event.ctrlKey;

      if (ctrlOrCmd && event.key === 'z' && !event.shiftKey) {
        event.preventDefault();
        if (canUndo) undo();
      }
      if (ctrlOrCmd && event.key === 'y' && !event.shiftKey) {
        event.preventDefault();
        if (canRedo) redo();
      }
      if (ctrlOrCmd && event.key === 'z' && event.shiftKey) {
        event.preventDefault();
        if (canRedo) redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [canUndo, canRedo, undo, redo]);

  const handleExportComplete = () => {
    markClean();
  };

  const handleDdlExecute = useCallback((_ddl: string): void => {
    setIsDdlPreviewOpen(false);
    setDdlApplyMessage('Schema applied successfully');
  }, []);

  const handleDdlClose = useCallback((): void => {
    setIsDdlPreviewOpen(false);
    setDdlApplyMessage(null);
    setDdlApplyError(null);
  }, []);

  const dismissDdlApplyMessage = () => {
    setDdlApplyMessage(null);
    setDdlApplyError(null);
  };

  const handleCancelDiscard = () => {
    setIsUnsavedDialogOpen(false);
    setPendingAction(null);
    setPendingImportDiagram(null);
  };

  const tableCount = diagram.tables.length;
  const columnCount = diagram.tables.reduce((sum, t) => sum + t.columns.length, 0);
  const relationshipCount = diagram.relationships.length;

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">Database Diagram</h1>
        <div className="app-actions">
          {isConnected && (
            <button
              type="button"
              className="disconnect-button"
              onClick={disconnect}
              aria-label="Disconnect from database"
            >
              Disconnect
            </button>
          )}
          <button
            type="button"
            className="add-table-button"
            onClick={handleAddTable}
            aria-label="Add a new table to the canvas"
          >
            Add Table
          </button>
          <button
            type="button"
            className="add-table-button"
            onClick={handleAddRelationship}
            aria-label="Add a relationship between tables"
          >
            Add Relationship
          </button>
          {/* ---- FR-16: multi-select, align, auto-arrange ---- */}
          <button
            type="button"
            className="select-all-button"
            onClick={selectAllTables}
            aria-label="Select all tables on the canvas"
          >
            Select All
          </button>
          <button
            type="button"
            className="align-button"
            onClick={() => alignTables('left')}
            aria-label="Align selected tables to the left"
          >
            Align Left
          </button>
          <button
            type="button"
            className="align-button"
            onClick={() => alignTables('center')}
            aria-label="Align selected tables to the center"
          >
            Align Center
          </button>
          <button
            type="button"
            className="align-button"
            onClick={() => alignTables('right')}
            aria-label="Align selected tables to the right"
          >
            Align Right
          </button>
          <button
            type="button"
            className="auto-arrange-button"
            onClick={autoArrangeTables}
            aria-label="Auto-arrange selected tables in a grid"
          >
            Auto Arrange
          </button>
          <button
            type="button"
            className="new-diagram-button"
            onClick={handleNewDiagram}
            aria-label="Create a new empty diagram"
          >
            New Diagram
          </button>
          <button
            type="button"
            className="undo-button"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo last editing operation"
          >
            Undo
          </button>
          <button
            type="button"
            className="redo-button"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo last undone operation"
          >
            Redo
          </button>
          <ExportButton diagram={diagram} onComplete={handleExportComplete} />
          <ImportButton onImport={handleImport} onError={handleImportError} />
          {isConnected && config && (
            <>
              <SchemaImportSelector
                config={config}
                onImport={handleImport}
              />
              <button
                type="button"
                className="export-button"
                onClick={() => setIsDdlPreviewOpen(true)}
                aria-label="Export diagram to PostgreSQL with DDL preview"
              >
                Export to PostgreSQL
              </button>
            </>
          )}
        </div>
        {status === 'connecting' && (
          <div className="connection-status connection-status--info" role="status" aria-live="polite">
            Connecting…
          </div>
        )}
        {status === 'error' && error && (
          <div className="connection-status connection-status--error" role="status" aria-live="polite">
            {error}
            <button
              type="button"
              onClick={clearMessage}
              className="connection-status-dismiss"
              aria-label="Dismiss error message"
            >
              ×
            </button>
          </div>
        )}
        {importError && (
          <div className="connection-status connection-status--error" role="alert" aria-live="polite">
            {importError}
            <button
              type="button"
              onClick={() => setImportErrorState(null)}
              className="connection-status-dismiss"
              aria-label="Dismiss import error"
            >
              ×
            </button>
          </div>
        )}
        {ddlApplyError && (
          <div className="connection-status connection-status--error" role="alert" aria-live="polite">
            {ddlApplyError}
            <button
              type="button"
              onClick={dismissDdlApplyMessage}
              className="connection-status-dismiss"
              aria-label="Dismiss apply error"
            >
              ×
            </button>
          </div>
        )}
        {ddlApplyMessage && (
          <div className="connection-status connection-status--success" role="status" aria-live="polite">
            {ddlApplyMessage}
            <button
              type="button"
              onClick={dismissDdlApplyMessage}
              className="connection-status-dismiss"
              aria-label="Dismiss apply message"
            >
              ×
            </button>
          </div>
        )}
        {restoredFromLocalStorage && !isRestoredNoticeDismissed && (
          <div className="connection-status connection-status--info" role="status" aria-live="polite">
            Diagram restored from your last session.
            <button
              type="button"
              onClick={() => setIsRestoredNoticeDismissed(true)}
              className="connection-status-dismiss"
              aria-label="Dismiss restore notice"
            >
              ×
            </button>
          </div>
        )}
      </header>
      <main className="app-main">
        <section className="connection-panel">
          <h2>Database Connection</h2>
          <div ref={connectionFormRef} id="connection-form" />
          {config && (
            <div className="connection-info">
              Connected to {config.host}:{config.port}/{config.database} as {config.user}
            </div>
          )}
        </section>
        <div
          className="diagram-canvas-container"
          tabIndex={0}
          role="region"
          aria-label="Diagram canvas"
        >
          <DiagramCanvas
            diagram={diagram}
            onTablePositionUpdate={handleTablePositionUpdate}
            onColumnPositionUpdate={handleColumnPositionUpdate}
            onTableUpdate={handleTableUpdate}
            onDeleteTable={handleDeleteTable}
            onDeleteRelationship={handleDeleteRelationship}
            onAddColumn={handleAddColumn}
            onRemoveColumn={handleRemoveColumn}
            onUpdateColumn={handleUpdateColumn}
            onAddUniqueConstraint={handleAddUniqueConstraint}
            onRemoveUniqueConstraint={handleRemoveUniqueConstraint}
            onUpdateUniqueConstraint={handleUpdateUniqueConstraint}
            columnPositions={columnPositions}
            selectedTableIds={selectedTableIds}
            onTableSelect={handleTableSelect}
            onCanvasClick={handleCanvasClick}
            onDrop={handleDrop}
            style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}
          />
          {isAddTableModalOpen && (
            <CreateTableModal
              isOpen
              onClose={() => setIsAddTableModalOpen(false)}
              onCreate={handleCreateTable}
            />
          )}
          {isAddRelationshipModalOpen && (
            <CreateRelationshipModal
              isOpen
              onClose={() => setIsAddRelationshipModalOpen(false)}
              tables={diagram.tables}
              onCreate={handleCreateRelationship}
            />
          )}
          {isDdlPreviewOpen && (
            <DdlPreview
              diagram={diagram}
              connection={config}
              isOpen={isDdlPreviewOpen}
              onClose={handleDdlClose}
              onExecute={handleDdlExecute}
            />
          )}
        </div>
        {isUnsavedDialogOpen && (
          <UnsavedChangesDialog
            isOpen={isUnsavedDialogOpen}
            onConfirm={confirmDiscard}
            onCancel={handleCancelDiscard}
            action={pendingAction ?? 'new-diagram'}
            tableCount={tableCount}
            columnCount={columnCount}
            relationshipCount={relationshipCount}
          />
        )}
      </main>
    </div>
  );
}
