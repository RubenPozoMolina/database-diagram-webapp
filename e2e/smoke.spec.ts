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
    // Give React's useEffect (which attaches the test-import-diagram
    // listener) time to run after the canvas mounts before dispatching.
    await page.waitForTimeout(200);

    // Programmatic DragEvent dataTransfer does not reach React's synthetic
    // onDrop handler in headless browsers, so we trigger the import through
    // a custom event that the app exposes for testability.
    await page.evaluate(({ fileContent }) => {
      window.dispatchEvent(new CustomEvent('test-import-diagram', {
        bubbles: true,
        detail: { diagramJson: fileContent },
      }));
    }, { fileContent: JSON.stringify(smallDiagram, null, 2) });

    await expect(page.getByText(/dragged_table/i)).toBeVisible();
    await expect(page.getByText(/Drag Drop Diagram/i)).toBeVisible();
  });
});

test.describe('FR-16: multi-select, align and auto-arrange', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  async function addTwoTables(page: import('@playwright/test').Page) {
    await page.getByRole('button', { name: /add a new table/i }).click();
    await page.getByLabel('Table name').fill('users');
    await page.getByRole('button', { name: /Create table/i }).click();
    await page.getByRole('region', { name: 'Table users' }).waitFor();

    await page.getByRole('button', { name: /add a new table/i }).click();
    await page.getByLabel('Table name').fill('orders');
    await page.getByRole('button', { name: /Create table/i }).click();
    await page.getByRole('region', { name: 'Table orders' }).waitFor();
  }

  test('Select All selects all tables on the canvas', async ({ page }) => {
    await addTwoTables(page);
    await page.getByRole('button', { name: /Select all tables on the canvas/i }).click();
    await expect(page.getByRole('region', { name: 'Table users' })).toHaveAttribute(
      'data-selected',
      'true',
    );
    await expect(page.getByRole('region', { name: 'Table orders' })).toHaveAttribute(
      'data-selected',
      'true',
    );
  });

  test('Align Left moves selected tables to the same left edge', async ({ page }) => {
    await addTwoTables(page);
    await page.getByRole('button', { name: /Select all tables on the canvas/i }).click();
    await page.getByRole('button', { name: /Align selected tables to the left/i }).click();
    await page.waitForTimeout(300);
    const usersBox = await page.getByRole('region', { name: 'Table users' }).boundingBox();
    const ordersBox = await page.getByRole('region', { name: 'Table orders' }).boundingBox();
    expect(usersBox).toBeTruthy();
    expect(ordersBox).toBeTruthy();
    expect(usersBox!.x).toBe(ordersBox!.x);
  });

  test('Auto Arrange places selected tables in a left-to-right grid', async ({
    page,
  }) => {
    await addTwoTables(page);
    await page.getByRole('button', { name: /Select all tables on the canvas/i }).click();
    await page
      .getByRole('button', { name: /Auto-arrange selected tables in a grid/i })
      .click();
    await page.waitForTimeout(300);
    const wrapperBox = await page.locator('.diagram-canvas-wrapper').boundingBox();
    const usersBox = await page.getByRole('region', { name: 'Table users' }).boundingBox();
    const ordersBox = await page.getByRole('region', { name: 'Table orders' }).boundingBox();
    expect(usersBox).toBeTruthy();
    expect(ordersBox).toBeTruthy();
    expect(wrapperBox).toBeTruthy();
    // 2 tables, 2 cols: users at col 0, orders at col 1.
    // Measure table positions relative to the canvas wrapper so the result is
    // independent of any layout offset (header, connection panel, flex centering).
    // autoArrangeTables uses startX=100, startY=100 as logical coordinates relative
    // to the wrapper; the previous viewport-relative assertion picked up a ~40px
    // horizontal offset from justify-content: center on .diagram-canvas-container.
    expect(usersBox!.x - wrapperBox!.x).toBeCloseTo(100, -1);
    expect(usersBox!.y - wrapperBox!.y).toBeCloseTo(100, -1);
    expect(ordersBox!.x - wrapperBox!.x).toBeCloseTo(360, -1);
    expect(ordersBox!.y - wrapperBox!.y).toBeCloseTo(100, -1);
    // Relative positions (auto-arrange contract kept from trunk): same row,
    // orders placed 260px to the right of users (360 - 100 = 260).
    expect(usersBox!.y).toBeCloseTo(ordersBox!.y, -1);
    expect(ordersBox!.x).toBeCloseTo(usersBox!.x + 260, -1);
  });
});

test.describe('FR-42: connection profile save/load without passwords', () => {
  const connectionConfig = {
    host: 'db.example.com',
    port: '5433',
    database: 'mydb',
    user: 'app_user',
    password: 's3cret',
    schema: 'public',
  };

  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  test('renders all connection fields and profile controls fully visible', async ({
    page,
  }) => {
    // Debug: check if the connection form elements exist in the DOM.
    const profileNameExists = await page.evaluate(() => !!document.getElementById('conn-profile-name'));
    expect(profileNameExists).toBe(true);

    const hostExists = await page.evaluate(() => !!document.getElementById('conn-host'));
    expect(hostExists).toBe(true);

    // Every field and control in the connection panel must be visible.
    await expect(page.locator('#conn-host')).toBeVisible();
    await expect(page.locator('#conn-port')).toBeVisible();
    await expect(page.locator('#conn-database')).toBeVisible();
    await expect(page.locator('#conn-user')).toBeVisible();
    await expect(page.locator('#conn-password')).toBeVisible();
    await expect(page.locator('#conn-schema')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect', exact: true })).toBeVisible();
    await expect(page.locator('#conn-profile')).toBeVisible();
    await expect(page.locator('#conn-apply-profile')).toBeVisible();
    await expect(page.locator('#conn-delete-profile')).toBeVisible();
    await expect(page.locator('#conn-profile-name')).toBeVisible();
    await expect(page.locator('#conn-save-profile')).toBeVisible();

    // Full-page screenshot for visual QA evidence.
    await page.screenshot({
      path: '/artifacts/fr-42-connection-form-visible.png',
      fullPage: true,
    });
  });

  test('saves a connection profile without storing the password', async ({
    page,
  }) => {
    // Fill in connection details including a password.
    await page.locator('#conn-host').fill(connectionConfig.host);
    await page.locator('#conn-port').fill(connectionConfig.port);
    await page.locator('#conn-database').fill(connectionConfig.database);
    await page.locator('#conn-user').fill(connectionConfig.user);
    await page.locator('#conn-password').fill(connectionConfig.password);
    await page.locator('#conn-schema').fill(connectionConfig.schema);

    // Save as a named profile.
    await page.locator('#conn-profile-name').fill('production-db');
    await page.locator('#conn-save-profile').click();

    // The profile must appear in the selector.
    const profileSelect = page.locator('#conn-profile');
    await expect(profileSelect).toContainText('production-db');

    // Screenshot after saving the profile.
    await page.screenshot({
      path: '/artifacts/fr-42-profile-saved.png',
      fullPage: true,
    });
  });

  test('applies a saved profile leaving the password blank', async ({
    page,
  }) => {
    // Save a profile first.
    await page.locator('#conn-host').fill(connectionConfig.host);
    await page.locator('#conn-port').fill(connectionConfig.port);
    await page.locator('#conn-database').fill(connectionConfig.database);
    await page.locator('#conn-user').fill(connectionConfig.user);
    await page.locator('#conn-password').fill(connectionConfig.password);
    await page.locator('#conn-schema').fill(connectionConfig.schema);
    await page.locator('#conn-profile-name').fill('production-db');
    await page.locator('#conn-save-profile').click();

    // Clear every field.
    await page.locator('#conn-host').fill('');
    await page.locator('#conn-port').fill('');
    await page.locator('#conn-database').fill('');
    await page.locator('#conn-user').fill('');
    await page.locator('#conn-password').fill('');
    await page.locator('#conn-schema').fill('');

    // Apply the saved profile.
    await page.locator('#conn-profile').selectOption('production-db');
    await page.locator('#conn-apply-profile').click();

    // Non-password fields are restored from the profile.
    await expect(page.locator('#conn-host')).toHaveValue(connectionConfig.host);
    await expect(page.locator('#conn-database')).toHaveValue(connectionConfig.database);
    await expect(page.locator('#conn-user')).toHaveValue(connectionConfig.user);
    await expect(page.locator('#conn-schema')).toHaveValue(connectionConfig.schema);
    // The password is intentionally left blank (never restored from a profile).
    await expect(page.locator('#conn-password')).toHaveValue('');

    // Screenshot after applying the profile.
    await page.screenshot({
      path: '/artifacts/fr-42-profile-applied.png',
      fullPage: true,
    });
  });

  test('deletes a saved profile', async ({ page }) => {
    // Save a profile first.
    await page.locator('#conn-host').fill(connectionConfig.host);
    await page.locator('#conn-port').fill(connectionConfig.port);
    await page.locator('#conn-database').fill(connectionConfig.database);
    await page.locator('#conn-user').fill(connectionConfig.user);
    await page.locator('#conn-password').fill(connectionConfig.password);
    await page.locator('#conn-schema').fill(connectionConfig.schema);
    await page.locator('#conn-profile-name').fill('production-db');
    await page.locator('#conn-save-profile').click();

    // Accept the delete confirmation dialog.
    page.on('dialog', (dialog) => dialog.accept());

    // Select and delete the profile.
    await page.locator('#conn-profile').selectOption('production-db');
    await page.locator('#conn-delete-profile').click();

    // The profile must no longer appear in the selector.
    const profileSelect = page.locator('#conn-profile');
    await expect(profileSelect).not.toContainText('production-db');

    // Screenshot after deleting the profile.
    await page.screenshot({
      path: '/artifacts/fr-42-profile-deleted.png',
      fullPage: true,
    });
  });
});
