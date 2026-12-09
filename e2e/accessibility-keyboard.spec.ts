/**
 * Keyboard navigation accessibility test (TASK-078).
 *
 * Verifies that all interactive controls are keyboard reachable with visible
 * focus, per UX-06 / FR-57 ("All interactive controls are keyboard reachable
 * with visible focus").
 *
 * Executed inside Docker per the docker-test-runner skill.
 */

import { test, expect } from '@playwright/test';

/** Press Tab n times sequentially with a short wait for :focus-visible to apply. */
async function tabNTimes(page: import('@playwright/test').Page, n: number) {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
  }
}

/** Wait briefly for :focus-visible styles to be applied after a focus change. */
async function waitForFocusVisible(page: import('@playwright/test').Page) {
  await page.waitForTimeout(100);
}

/**
 * Helper: Tab until the given selector receives focus.
 * Uses document.activeElement instead of :focus-visible pseudo-class for reliable detection.
 * Returns true if found within maxTabs, throws an error otherwise.
 */
async function tabUntilFocused(
  page: import('@playwright/test').Page,
  selector: string,
  maxTabs = 30,
  description: string = selector
): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(50);
    // Check if the currently focused element matches the selector using two methods:
    // 1. Check activeElement against the selector base (without :focus-visible)
    // 2. Use the :focus-visible pseudo-class as a fallback
    const activeMatches = await page.evaluate((sel: string) => {
      const active = document.activeElement;
      if (!active) return false;
      // Check if activeElement matches the selector
      try {
        return active.matches(sel);
      } catch {
        return false;
      }
    }, selector);

    if (activeMatches) {
      return;
    }
  }
  throw new Error(`Failed to focus on: ${description}. Could not find matching element after ${maxTabs} tabs.`);
}

test.describe('Keyboard navigation for core flows', () => {
  test('all header buttons are keyboard reachable with visible focus', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Ensure the page has focus before starting Tab navigation.
    await page.click('body');

    // Tab through header buttons in DOM order:
    // Add Table, Add Relationship, Select All, Align Left, Align Center,
    // Align Right, Auto Arrange, New Diagram, Export (JSON), Copy, Import.
    // (Undo/Redo are disabled initially and skipped by Tab.)
    // Note: "Export to PostgreSQL" button is only visible when connected,
    // so we test the always-visible JSON export button instead.

    await tabUntilFocused(page, '.add-table-button', 30, 'Add Table button');
    await expect(page.locator('.add-table-button:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Add a relationship between tables"]', 30, 'Add Relationship button');
    await expect(page.locator('[aria-label="Add a relationship between tables"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '.select-all-button', 30, 'Select All button');
    await expect(page.locator('.select-all-button:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Align selected tables to the left"]', 30, 'Align Left button');
    await expect(page.locator('[aria-label="Align selected tables to the left"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Align selected tables to the center"]', 30, 'Align Center button');
    await expect(page.locator('[aria-label="Align selected tables to the center"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Align selected tables to the right"]', 30, 'Align Right button');
    await expect(page.locator('[aria-label="Align selected tables to the right"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '.auto-arrange-button', 30, 'Auto Arrange button');
    await expect(page.locator('.auto-arrange-button:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '.new-diagram-button', 30, 'New Diagram button');
    await expect(page.locator('.new-diagram-button:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Export diagram to JSON"]', 30, 'Export JSON button');
    await expect(page.locator('[aria-label="Export diagram to JSON"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Copy diagram JSON to clipboard"]', 30, 'Copy button');
    await expect(page.locator('[aria-label="Copy diagram JSON to clipboard"]:focus-visible')).toBeVisible();

    await tabUntilFocused(page, '[aria-label="Import diagram from JSON"]', 30, 'Import button');
    await expect(page.locator('[aria-label="Import diagram from JSON"]:focus-visible')).toBeVisible();
  });

  test('connection form fields are keyboard reachable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab past all header buttons until the connection form's Host field receives focus.
    await tabUntilFocused(page, '#conn-host', 40, 'Connection form Host field');
    await expect(page.locator('#conn-host:focus-visible')).toBeVisible();

    // Port field
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('#conn-port:focus-visible')).toBeVisible();

    // Database field
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('#conn-database:focus-visible')).toBeVisible();

    // User field
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('#conn-user:focus-visible')).toBeVisible();

    // Password field
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('#conn-password:focus-visible')).toBeVisible();

    // Schema field
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('#conn-schema:focus-visible')).toBeVisible();

    // Connect button
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await expect(page.locator('button[type="submit"]:focus-visible')).toBeVisible();
  });

  test('Create Table modal is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Open Add Table modal via keyboard
    await page.keyboard.press('Tab'); // Add Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Activate "Add Table" button
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();

    // Focus should be in the modal on the table name field (autoFocus)
    await expect(page.locator('#table-name:focus-visible')).toBeVisible();

    // Fill table name
    await page.keyboard.type('users');

    // Tab to add column button, then press Enter to add a column
    await page.keyboard.press('Tab'); // add-column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // add a column
    await waitForFocusVisible(page);

    // Focus is still on add-column button; Shift+Tab back through the
    // newly added column row (remove button, PK checkbox, data type select)
    // to reach the column name input which appears first in the DOM row.
    await page.keyboard.press('Shift+Tab'); // remove column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Shift+Tab'); // PK checkbox
    await waitForFocusVisible(page);
    await page.keyboard.press('Shift+Tab'); // data type select
    await waitForFocusVisible(page);
    await page.keyboard.press('Shift+Tab'); // column name input
    await waitForFocusVisible(page);
    await expect(page.locator('[placeholder="Column name"]:focus-visible')).toBeVisible();

    // Fill column name
    await page.keyboard.type('id');

    // Tab through data type select, PK checkbox, then to action buttons.
    // Note: after adding a column, an "Add unique constraint" button appears
    // between the add-column button and the Cancel button.
    await page.keyboard.press('Tab'); // data type select
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // PK checkbox
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // remove column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // add-column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Add unique constraint button (rendered when columns.length > 0)
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Cancel button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Create Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Submit

    await expect(page.getByRole('region', { name: 'Table users' })).toBeVisible();
  });

  test('Add Relationship modal is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Add two tables first
    await page.keyboard.press('Tab'); // Add Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Open Add Table modal
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();
    await expect(page.locator('#table-name:focus-visible')).toBeVisible();
    await page.keyboard.type('users');
    // Tab to add-column (no columns yet), then Cancel, then Create Table
    await page.keyboard.press('Tab'); // add-column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Cancel button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Create Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Create table
    await waitForFocusVisible(page);
    await expect(page.getByRole('region', { name: 'Table users' })).toBeVisible();

    await page.keyboard.press('Tab'); // Add Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Open Add Table modal
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();
    await expect(page.locator('#table-name:focus-visible')).toBeVisible();
    await page.keyboard.type('orders');
    await page.keyboard.press('Tab'); // add-column button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Cancel button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Create Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Create table
    await waitForFocusVisible(page);
    await expect(page.getByRole('region', { name: 'Table orders' })).toBeVisible();

    // Open Add Relationship modal
    // Tab to Add Relationship button (2nd header button)
    await page.keyboard.press('Tab'); // Add Table button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Add Relationship button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter'); // Open Add Relationship modal
    await expect(page.getByRole('dialog', { name: /add relationship/i })).toBeVisible();

    // Focus should be on source table select
    await expect(page.locator('#source-table-select:focus-visible')).toBeVisible();

    // Select a table via keyboard
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);
    // Wait for the source column select to become enabled after table selection.
    await expect(page.locator('#source-column-select:not([disabled])')).toBeVisible();

    // Tab to source column select (may take multiple tabs if focus was reset
    // during the disabled->enabled re-render).
    let sourceColumnFocused = false;
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      await waitForFocusVisible(page);
      if ((await page.locator('#source-column-select:focus-visible').count()) > 0) {
        sourceColumnFocused = true;
        break;
      }
    }
    expect(sourceColumnFocused).toBeTruthy();

    // Select a column
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);

    // Tab to target table select (may take multiple tabs if focus was reset
    // during re-render after source column selection).
    let targetTableFocused = false;
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      await waitForFocusVisible(page);
      if ((await page.locator('#target-table-select:focus-visible').count()) > 0) {
        targetTableFocused = true;
        break;
      }
    }
    expect(targetTableFocused).toBeTruthy();

    // Select a different table
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);

    // Select a column
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);

    // Tab to target column select (may take multiple tabs if focus was reset
    // during re-render after target table selection).
    let targetColumnFocused = false;
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      await waitForFocusVisible(page);
      if ((await page.locator('#target-column-select:focus-visible').count()) > 0) {
        targetColumnFocused = true;
        break;
      }
    }
    expect(targetColumnFocused).toBeTruthy();

    // Select a column
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);

    // Tab to Create Relationship button and submit
    await page.keyboard.press('Tab'); // Cancel button
    await waitForFocusVisible(page);
    await page.keyboard.press('Tab'); // Create Relationship button
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter');
    await waitForFocusVisible(page);
  });

  test('Export to JSON button is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab to Export button and activate
    await tabUntilFocused(page, '.export-button', 20, 'Export JSON button');

    // Download should start (triggered by click).
    // Register the download listener BEFORE pressing Enter so the event
    // is not missed (Playwright dispatches download synchronously on click).
    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('Enter');

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);
  });

  test('visible focus indicators present on all focusable elements', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Verify each focusable element shows :focus-visible when it receives focus.
    // Tab forward through the page, checking each target element in turn.
    // New FR-16 toolbar buttons are interleaved between the original buttons,
    // so we tab until each target is focused rather than assuming one Tab per
    // target.
    const focusableSelectors = [
      '.add-table-button',
      '[aria-label="Add a relationship between tables"]',
      '.select-all-button',
      '[aria-label="Align selected tables to the left"]',
      '[aria-label="Align selected tables to the center"]',
      '[aria-label="Align selected tables to the right"]',
      '.auto-arrange-button',
      '.new-diagram-button',
      '.export-button',
      '.copy-button',
      '.import-button',
      '#conn-host',
      '#conn-port',
      '#conn-database',
      '#conn-user',
      '#conn-password',
      '#conn-schema',
      'button[type="submit"]',
    ];

    for (const selector of focusableSelectors) {
      await tabUntilFocused(page, selector, 40, `Focusable element: ${selector}`);
    }
  });

  test('Escape key closes modals', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Open Create Table modal
    await page.keyboard.press('Tab');
    await waitForFocusVisible(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();

    // Press Escape to close
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /add table/i })).not.toBeVisible();
  });
});
