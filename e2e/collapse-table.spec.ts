import { test, expect } from '@playwright/test';

test.describe('Collapse/Expand table (FR-17)', () => {
  const diagram = {
    version: '1.0.0',
    diagram: {
      id: 'collapse-0001',
      name: 'Collapse Diagram',
      tables: [
        {
          id: 'collapse-table-users',
          name: 'users',
          x: 100,
          y: 100,
          width: 240,
          height: 200,
          columns: [
            {
              id: 'collapse-col-1',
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
              id: 'collapse-col-2',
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
          id: 'collapse-table-labels',
          name: 'labels',
          x: 450,
          y: 100,
          width: 240,
          height: 200,
          columns: [
            {
              id: 'collapse-col-3',
              name: 'name',
              type: 'varchar',
              length: 100,
              nullable: false,
              primaryKey: false,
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
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'collapse-diagram.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(diagram, null, 2)),
    });
    await expect(page.getByText(/users/i)).toBeVisible();
    await expect(page.getByText(/labels/i)).toBeVisible();
  });

  test('collapses a table to show only its name and primary keys', async ({
    page,
  }) => {
    const users = page.getByRole('region', { name: 'Table users' });
    await expect(users).toBeVisible();

    // Expanded by default: full column list visible.
    await expect(users.getByText(/id: serial/)).toBeVisible();
    await expect(users.getByText(/email: varchar/)).toBeVisible();
    await expect(users.getByText('Keys:')).not.toBeVisible();
    await expect(
      users.getByRole('button', { name: /Add a new column to this table/i }),
    ).toBeVisible();

    // Collapse: only table name + primary keys remain.
    await page.getByLabel('Collapse table users').click();
    await page.screenshot({
      path: 'qa-artifacts/collapse-table-users-collapsed.png',
      fullPage: true,
    });

    await expect(users.getByText('Keys:')).toBeVisible();
    await expect(users.getByText('🔑 PK id')).toBeVisible();
    await expect(users.getByText(/id: serial/)).not.toBeVisible();
    await expect(users.getByText(/email: varchar/)).not.toBeVisible();
    await expect(
      users.getByRole('button', { name: /Add a new column to this table/i }),
    ).not.toBeVisible();
    await expect(users.getByLabel('Expand table users')).toBeVisible();

    // Expand restores the full column list.
    await page.getByLabel('Expand table users').click();
    await page.screenshot({
      path: 'qa-artifacts/collapse-table-users-expanded.png',
      fullPage: true,
    });

    await expect(users.getByText(/id: serial/)).toBeVisible();
    await expect(users.getByText(/email: varchar/)).toBeVisible();
    await expect(users.getByText('Keys:')).not.toBeVisible();
    await expect(
      users.getByRole('button', { name: /Add a new column to this table/i }),
    ).toBeVisible();
  });

  test('shows "No primary key" when a collapsed table has no primary key', async ({
    page,
  }) => {
    const labels = page.getByRole('region', { name: 'Table labels' });
    await expect(labels).toBeVisible();

    await page.getByLabel('Collapse table labels').click();
    await page.screenshot({
      path: 'qa-artifacts/collapse-table-labels-collapsed.png',
      fullPage: true,
    });

    await expect(labels.getByText('Keys:')).toBeVisible();
    await expect(labels.getByText('No primary key')).toBeVisible();
    await expect(labels.getByText('🔑 PK')).not.toBeVisible();
    await expect(labels.getByText(/name: varchar/)).not.toBeVisible();

    await page.getByLabel('Expand table labels').click();
    await expect(labels.getByText(/name: varchar/)).toBeVisible();
  });
});
