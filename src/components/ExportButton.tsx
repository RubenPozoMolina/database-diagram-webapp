import { useState } from 'react';
import type { Diagram } from '../types/diagram';
import { serializeDiagram } from '../serialization/diagramSerializer';

interface ExportButtonProps {
  diagram: Diagram;
  onComplete?: () => void;
}

type CopyStatus = 'idle' | 'copied' | 'error';

export function ExportButton({ diagram, onComplete }: ExportButtonProps) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');

  const handleExport = () => {
    const exportPayload = serializeDiagram(diagram);
    const blob = new Blob(
      [JSON.stringify(exportPayload, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);

    const fileName = `${diagram.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'diagram'}.json`;

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    // Release the blob URL once the download has been triggered.
    setTimeout(() => URL.revokeObjectURL(url), 0);
    onComplete?.();
  };

  const handleCopy = async () => {
    const json = JSON.stringify(serializeDiagram(diagram), null, 2);
    setCopyStatus('idle');
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await clipboard.writeText(json);
      setCopyStatus('copied');
      onComplete?.();
      setTimeout(() => setCopyStatus('idle'), 2000);
    } catch {
      setCopyStatus('error');
      setTimeout(() => setCopyStatus('idle'), 2000);
    }
  };

  return (
    <div className="export-controls">
      <button
        type="button"
        className="export-button"
        onClick={handleExport}
        aria-label="Export diagram to JSON"
      >
        Export to JSON
      </button>
      <button
        type="button"
        className="copy-button"
        onClick={handleCopy}
        aria-label="Copy diagram JSON to clipboard"
        aria-pressed={copyStatus === 'copied'}
      >
        {copyStatus === 'copied' ? 'Copied!' : 'Copy to clipboard'}
      </button>
      {copyStatus === 'error' && (
        <span className="copy-error" role="alert">
          Could not copy to clipboard
        </span>
      )}
    </div>
  );
}
