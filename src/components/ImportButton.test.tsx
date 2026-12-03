import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ImportButton } from './ImportButton';
import { createEmptyDiagram } from '../types/diagram';
import {
  DIAGRAM_JSON_VERSION,
  serializeDiagram,
} from '../serialization/diagramSerializer';

/**
 * Build a File-like object for jsdom.
 *
 * jsdom's File constructor rejects array bits in this environment
 * ("parameter 1 is not an iterable object"), so build the file from a
 * Blob instead and give it a name. The component under test only reads
 * `name`/`type` and passes the file to FileReader, so a Blob with a name
 * behaves identically to a real File.
 */
function createFile(content: string | string[], name: string, type: string): File {
  const textContent = Array.isArray(content) ? content.join('') : content;
  // textContent is always a string, so it is a valid BlobPart. Passing the
  // original `content` (which may be a string[]) breaks the Blob constructor
  // in jsdom ("parameter 1 is not an iterable object" / invalid BlobPart).
  const blob = new Blob([textContent], { type });
  Object.defineProperty(blob, 'name', { value: name, configurable: true });
  // Stash the text content so the FileReader mock can read it synchronously.
  Object.defineProperty(blob, '_content', { value: textContent, configurable: true });
  return blob as unknown as File;
}

/**
 * Mock FileReader for jsdom: readAsText() synchronously triggers onload
 * with the file's text content as reader.result. This lets the component's
 * handleFileSelect → FileReader → onload → JSON.parse → onImport/onError
 * chain execute synchronously inside fireEvent.change.
 */
vi.stubGlobal(
  'FileReader',
  class FileReaderMock {
    result: string | null = null;
    onload: ((this: any, ev: any) => void) | null = null;
    onerror: ((this: any, ev: any) => void) | null = null;

    readAsText(file: File | Blob) {
      const content = (file as { _content?: string })._content ?? '';
      this.result = content;
      if (this.onload) {
        this.onload.call(this, null);
      }
    }

    abort() {}
  } as any,
);

describe('ImportButton', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders an Import from JSON button', () => {
    render(<ImportButton onImport={vi.fn()} onError={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: /import diagram from json/i }),
    ).toBeInTheDocument();
  });

  it('is keyboard-focusable and announces itself to assistive technology', () => {
    render(<ImportButton onImport={vi.fn()} onError={vi.fn()} />);
    const button = screen.getByRole('button', { name: /import diagram from json/i });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('aria-label', 'Import diagram from JSON');
  });

  it('triggers a hidden file input when clicked', () => {
    const clickSpy = vi.fn();
    const { container } = render(<ImportButton onImport={vi.fn()} onError={vi.fn()} />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).not.toBeNull();
    vi.spyOn(fileInput, 'click').mockImplementation(clickSpy);

    fireEvent.click(screen.getByRole('button', { name: /import diagram from json/i }));
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('calls onError when a non-JSON file is selected', () => {
    const onError = vi.fn();
    const onImport = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = createFile(['not json'], 'diagram.txt', 'text/plain');
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/please select a json file/i),
    );
  });

  it('imports a valid diagram and calls onImport', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const diagram = createEmptyDiagram('Imported Diagram');
    diagram.tables.push({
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
          nullable: false,
          primaryKey: true,
        },
      ],
      indexes: [],
    });
    const exportPayload = serializeDiagram(diagram);
    const jsonString = JSON.stringify(exportPayload);
    const file = createFile([jsonString], 'diagram.json', 'application/json');

    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    const imported = onImport.mock.calls[0][0];
    expect(imported.name).toBe('Imported Diagram');
    expect(imported.tables).toHaveLength(1);
    expect(imported.tables[0].name).toBe('users');
    expect(imported.tables[0].columns).toHaveLength(1);
    expect(imported.relationships).toEqual([]);
  });

  it('calls onError for invalid JSON', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const file = createFile(['not valid json{{{'], 'bad.json', 'application/json');
    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/invalid json/i),
    );
  });

  it('calls onError for unsupported schema version', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const payload = {
      version: '9.9.9',
      diagram: {
        id: 'some-id',
        name: 'Bad Version',
        tables: [],
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    };
    const file = createFile([JSON.stringify(payload)], 'bad-version.json', 'application/json');
    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/unsupported diagram file version/i),
    );
  });

  it('calls onError for missing diagram root', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const file = createFile(
      JSON.stringify({ version: DIAGRAM_JSON_VERSION }),
      'no-diagram.json',
      'application/json',
    );
    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/missing version or diagram root/i),
    );
  });

  /* ---- FR-28: file size limit ---- */

  it('rejects a file above the configurable size limit', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    // Build a small JSON payload but override the Blob size to simulate a large file.
    const payload = {
      version: DIAGRAM_JSON_VERSION,
      diagram: {
        id: 'table-1',
        name: 'Large File',
        tables: [],
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    };
    const file = createFile(JSON.stringify(payload), 'large.json', 'application/json');
    Object.defineProperty(file, 'size', { value: 11 * 1024 * 1024, configurable: true }); // 11 MB

    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(
      expect.stringMatching(/file is too large/i),
    );
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining('10 MB'),
    );
  });

  it('accepts a file at or below the size limit', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const diagram = createEmptyDiagram('Within Limit');
    diagram.tables.push({
      id: 'table-1',
      name: 'users',
      x: 100,
      y: 100,
      width: 240,
      height: 200,
      columns: [],
      indexes: [],
    });
    const exportPayload = serializeDiagram(diagram);
    const jsonString = JSON.stringify(exportPayload);
    const file = createFile([jsonString], 'within-limit.json', 'application/json');
    // Override size to exactly 10 MB (at the limit, should be accepted).
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024, configurable: true });

    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('round-trips through export then import', () => {
    const onImport = vi.fn();
    const onError = vi.fn();
    render(<ImportButton onImport={onImport} onError={onError} />);

    const original = createEmptyDiagram('Round Trip');
    original.tables.push({
      id: 'table-1',
      name: 'products',
      x: 200,
      y: 150,
      width: 240,
      height: 200,
      columns: [
        {
          id: 'col-1',
          name: 'id',
          dataType: 'serial',
          nullable: false,
          primaryKey: true,
        },
        {
          id: 'col-2',
          name: 'name',
          dataType: 'varchar',
          nullable: false,
          primaryKey: false,
        },
      ],
      indexes: [],
    });
    original.relationships.push({
      id: 'rel-1',
      sourceTableId: 'table-1',
      targetTableId: 'table-1',
    });

    const exportPayload = serializeDiagram(original);
    const jsonString = JSON.stringify(exportPayload);
    const file = createFile([jsonString], 'roundtrip.json', 'application/json');

    const input = document.querySelector('input[type="file"]')!;
    Object.defineProperty(input, 'files', { value: [file] });
    fireEvent.change(input);

    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    const imported = onImport.mock.calls[0][0];
    expect(imported.name).toBe('Round Trip');
    expect(imported.tables).toHaveLength(1);
    expect(imported.tables[0].name).toBe('products');
    expect(imported.tables[0].columns).toHaveLength(2);
    expect(imported.tables[0].columns[0].dataType).toBe('serial');
    expect(imported.tables[0].columns[0].primaryKey).toBe(true);
    expect(imported.tables[0].columns[1].dataType).toBe('varchar');
    expect(imported.relationships).toHaveLength(1);
  });
});
