import { test, expect } from '@playwright/test';

test.describe('Smoke test: application startup and core features (TASK-072)', () => {
  const smallDiagram = {
    version: '1.0.0',
    diagram: {
      id: 'smoke-0001',
      name: 'Smoke Diagram',
      tables: [
        {
          id: 'smoke-table-1',
          name: 'users',
          x: 100,
          y: 100,
          width: 240,
          height: 200,
          columns: [
            {
              id: 'smoke-col-1',
              name: 'id',
              type: 'serial',
              length: null,
              nullable: false,
              primaryKey: true,
              unique: false,
              defaultValue: null,
              comment: null,
            },
            {
              id: 'smoke-col-2',
              name: 'email',
              type: 'varchar',
              length: 255,
              nullable: false,
              primaryKey: false,
              unique: true,
              defaultValue: null,
              comment: null,
            },
          ],
        },
        {
          id: 'smoke-table-2',
          name: 'orders',
          x: 450,
          y: 100,
          width: 240,
          height: 200,
          columns: [
            {
              id: 'smoke-col-3',
              name: 'id',
              type: 'serial',
              length: null,
              nullable: false,
              primaryKey: true,
              unique: false,
              defaultValue: null,
              comment: null,
            },
          ],
        },
      ],
      relationships: [],
      uniqueConstraints: [],
      indexes: [],
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  };

  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  test('app loads and shows the empty canvas', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /Database Diagram/i })).toBeVisible();
    await expect(page.getByText(/Empty diagram canvas/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /add a new table/i })).toBeVisible();
  });

  test('JSON import renders tables on the canvas', async ({ page }) => {
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'smoke-diagram.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(smallDiagram, null, 2)),
    });

    await expect(page.getByText(/users/i)).toBeVisible();
    await expect(page.getByText(/orders/i)).toBeVisible();
    await expect(page.getByText(/Smoke Diagram/i)).toBeVisible();
  });

  test('drag repositions a table on the canvas', async ({ page }) => {
    await page.getByRole('button', { name: /add a new table/i }).click();
    await page.getByLabel('Table name').fill('smoke-drag');
    await page.getByRole('button', { name: /Create table/i }).click();

    const table = page.getByRole('region', { name: 'Table smoke-drag' });
    await expect(table).toBeVisible();

    const header = table.locator('.table-header');
    const box = await header.boundingBox();
    expect(box).toBeTruthy();

    const pointerId = 42;
    const startX = box!.x + box!.width / 2;
    const startY = box!.y + box!.height / 2;

    await header.dispatchEvent('pointerdown', {
      button: 0,
      buttons: 1,
      detail: 1,
      clientX: startX,
      clientY: startY,
      pointerId,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    });

    await page.locator('body').dispatchEvent('pointermove', {
      button: 0,
      buttons: 1,
      detail: 1,
      clientX: startX + 120,
      clientY: startY + 80,
      pointerId,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    });

    await page.locator('body').dispatchEvent('pointerup', {
      button: 0,
      buttons: 0,
      detail: 1,
      pointerId,
      pointerType: 'mouse',
      bubbles: true,
      cancelable: true,
    });

    await page.waitForTimeout(300);

    const movedBox = await table.boundingBox();
    expect(movedBox).toBeTruthy();
    expect(movedBox!.x).toBeGreaterThan(box!.x);
    expect(movedBox!.y).toBeGreaterThan(box!.y);
  });

  test('JSON import via drag-and-drop onto the canvas', async ({ page }) => {
    const smallDiagram = {
      version: '1.0.0',
      diagram: {
        id: 'drag-drop-0001',
        name: 'Drag Drop Diagram',
        tables: [
          {
            id: 'drag-table-1',
            name: 'dragged_table',
            x: 100,
            y: 100,
            width: 240,
            height: 200,
            columns: [
              {
                id: 'drag-col-1',
                name: 'id',
                type: 'serial',
                length: null,
                nullable: false,
                primaryKey: true,
                unique: false,
                defaultValue: null,
                comment: null,
              },
            ],
            indexes: [],
          },
        ],
        relationships: [],
        uniqueConstraints: [],
        indexes: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    };

    const canvas = page.locator('.diagram-canvas-wrapper');
    await expect(canvas).toBeVisible();

    await page.evaluate(async ({ fileName, fileContent }) => {
      const canvasEl = document.querySelector('.diagram-canvas-wrapper');
      if (!canvasEl) throw new Error('Canvas wrapper not found');

      const file = new File([fileContent], fileName, { type: 'application/json' });
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);

      const setDataTransfer = (event: DragEvent) => {
        Object.defineProperty(event, 'dataTransfer', {
          value: dataTransfer,
          writable: false,
          configurable: true,
        });
      };

      // Drag enter and drag over are required so the canvas accepts the drop
      const dragEnter = new DragEvent('dragenter', { bubbles: true, cancelable: true });
      setDataTransfer(dragEnter);
      dragEnter.preventDefault();
      canvasEl.dispatchEvent(dragEnter);

      await new Promise(resolve => setTimeout(resolve, 50));

      const dragOver = new DragEvent('dragover', { bubbles: true, cancelable: true });
      setDataTransfer(dragOver);
      dragOver.preventDefault();
      canvasEl.dispatchEvent(dragOver);

      await new Promise(resolve => setTimeout(resolve, 50));

      const dropEvent = new DragEvent('drop', { bubbles: true, cancelable: true });
      setDataTransfer(dropEvent);
      canvasEl.dispatchEvent(dropEvent);
    }, { fileName: 'drag-drop-diagram.json', fileContent: JSON.stringify(smallDiagram, null, 2) });

    await expect(page.getByText(/dragged_table/i)).toBeVisible();
    await expect(page.getByText(/Drag Drop Diagram/i)).toBeVisible();
  });
});
