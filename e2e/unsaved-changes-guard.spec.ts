import { test, expect } from '@playwright/test';

test.describe('Unsaved changes guard (FR-50)', () => {
  test('shows confirmation dialog when creating a new diagram over unsaved work', async ({ page }) => {
    await page.goto('/');

    // Add a table to make the diagram dirty.
    await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
    await page.getByLabelText('Table name').fill('users');
    await page.getByRole('button', { name: /create table/i }).click();

    // The table should be visible on the canvas.
    await expect(page.getByText('users')).toBeVisible();

    // Click "New Diagram" - confirmation dialog should appear.
    await page.getByRole('button', { name: /Create a new empty diagram/i }).click();

    // Dialog should be visible with unsaved changes message.
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();
    await expect(page.getByText(/1 table/)).toBeVisible();

    // Cancel should keep the diagram.
    await page.getByRole('button', { name: /Cancel/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByText('users')).toBeVisible();
  });

  test('creates a new diagram after confirming discard', async ({ page }) => {
    await page.goto('/');

    // Add a table to make the diagram dirty.
    await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
    await page.getByLabelText('Table name').fill('users');
    await page.getByRole('button', { name: /create table/i }).click();
    await expect(page.getByText('users')).toBeVisible();

    // Click "New Diagram" - confirmation dialog should appear.
    await page.getByRole('button', { name: /Create a new empty diagram/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // Confirm discard.
    await page.getByRole('button', { name: /Discard and create a new diagram/i }).click();

    // Dialog closes and canvas is empty again.
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByText(/Empty diagram canvas/i)).toBeVisible();
  });

  test('does not show confirmation when creating new diagram with no changes', async ({ page }) => {
    await page.goto('/');

    // Click "New Diagram" on a clean diagram - no dialog should appear.
    await page.getByRole('button', { name: /Create a new empty diagram/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByText(/Empty diagram canvas/i)).toBeVisible();
  });

  test('shows confirmation dialog when importing over unsaved work', async ({ page }) => {
    await page.goto('/');

    // Add a table to make the diagram dirty.
    await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
    await page.getByLabelText('Table name').fill('users');
    await page.getByRole('button', { name: /create table/i }).click();
    await expect(page.getByText('users')).toBeVisible();

    // Trigger import via hidden file input.
    const fileInput = page.locator('input[type="file"]');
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
    await fileInput.setInputFiles({
      name: 'diagram.json',
      mimeType: 'application/json',
      buffer: Buffer.from(validJson),
    });

    // Confirmation dialog should appear instead of importing.
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText(/unsaved changes/i)).toBeVisible();
    // Diagram should still show the users table (not replaced).
    await expect(page.getByText('users')).toBeVisible();
  });

  test('imports diagram after confirming discard', async ({ page }) => {
    await page.goto('/');

    // Add a table to make the diagram dirty.
    await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
    await page.getByLabelText('Table name').fill('users');
    await page.getByRole('button', { name: /create table/i }).click();
    await expect(page.getByText('users')).toBeVisible();

    // Trigger import via hidden file input.
    const fileInput = page.locator('input[type="file"]');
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
    await fileInput.setInputFiles({
      name: 'diagram.json',
      mimeType: 'application/json',
      buffer: Buffer.from(validJson),
    });

    // Confirmation dialog should appear.
    await expect(page.getByRole('dialog')).toBeVisible();

    // Confirm discard and import.
    await page.getByRole('button', { name: /Discard and import a diagram/i }).click();

    // Imported diagram replaces the old one.
    await expect(page.getByText('users')).not.toBeVisible();
    await expect(page.getByText('imported_table')).toBeVisible();
    await expect(page.getByText(/Imported Diagram/i)).toBeVisible();
  });

  test('clears dirty state after export - no confirmation on new diagram', async ({ page }) => {
    await page.goto('/');

    // Add a table to make the diagram dirty.
    await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
    await page.getByLabelText('Table name').fill('users');
    await page.getByRole('button', { name: /create table/i }).click();
    await expect(page.getByText('users')).toBeVisible();

    // Click Export to JSON - download starts, dirty state cleared.
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /export diagram to json/i }).click();
    await downloadPromise;

    // After export, clicking New Diagram should NOT show confirmation dialog.
    await page.getByRole('button', { name: /Create a new empty diagram/i }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByText(/Empty diagram canvas/i)).toBeVisible();
  });
});
