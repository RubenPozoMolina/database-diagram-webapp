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

test.describe('Keyboard navigation for core flows', () => {
  test('all header buttons are keyboard reachable with visible focus', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab through header buttons
    await page.keyboard.press('Tab');
    await expect(page.locator('.add-table-button:focus-visible')).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(page.locator('[aria-label="Add a relationship between tables"]:focus-visible')).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(page.locator('.new-diagram-button:focus-visible')).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(page.locator('.export-button:focus-visible')).toBeVisible();

    await page.keyboard.press('Tab');
    await expect(page.locator('.import-button:focus-visible')).toBeVisible();
  });

  test('connection form fields are keyboard reachable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab to connection form
    // Host field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-host:focus-visible')).toBeVisible();

    // Port field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-port:focus-visible')).toBeVisible();

    // Database field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-database:focus-visible')).toBeVisible();

    // User field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-user:focus-visible')).toBeVisible();

    // Password field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-password:focus-visible')).toBeVisible();

    // Schema field
    await page.keyboard.press('Tab');
    await expect(page.locator('#conn-schema:focus-visible')).toBeVisible();

    // Connect button
    await page.keyboard.press('Tab');
    await expect(page.locator('button[type="submit"]:focus-visible')).toBeVisible();
  });

  test('Create Table modal is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Open Add Table modal via keyboard
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter'); // Activate "Add Table" button
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();

    // Focus should be in the modal
    await expect(page.locator('#table-name:focus-visible')).toBeVisible();

    // Fill table name
    await page.keyboard.type('users');

    // Tab to add column button
    await page.keyboard.press('Tab');

    // Tab through column fields
    await page.keyboard.press('Tab');
    await expect(page.locator('[placeholder="Column name"]:focus-visible')).toBeVisible();

    // Submit form
    await page.keyboard.press('Tab'); // Create Table button
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Table users' })).toBeVisible();
  });

  test('Add Relationship modal is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Add two tables first
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter'); // Add Table
    await page.keyboard.type('users');
    await page.keyboard.press('Tab'); // Create Table
    await page.keyboard.press('Enter');

    await page.keyboard.press('Tab'); // Add Table again
    await page.keyboard.press('Enter');
    await page.keyboard.type('orders');
    await page.keyboard.press('Tab'); // Create Table
    await page.keyboard.press('Enter');

    await expect(page.getByRole('region', { name: 'Table users' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Table orders' })).toBeVisible();

    // Open Add Relationship modal
    // Tab to Add Relationship button
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab'); // skip Add Table (already used)
    await page.keyboard.press('Enter'); // Add Relationship
    await expect(page.getByRole('dialog', { name: /add relationship/i })).toBeVisible();
  });

  test('Export to JSON button is keyboard operable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab to Export button and activate
    let focused = false;
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      const el = page.locator('.export-button:focus-visible');
      if ((await el.count()) > 0) {
        focused = true;
        break;
      }
    }
    expect(focused).toBeTruthy();

    await page.keyboard.press('Enter');

    // Download should start (triggered by click)
    const download = await page.waitForEvent('download');
    expect(download.suggestedFilename()).toMatch(/\.json$/);
  });

  test('visible focus indicators present on all focusable elements', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Tab through all elements and verify focus-visible is present
    const focusableSelectors = [
      '.add-table-button',
      '[aria-label="Add a relationship between tables"]',
      '.new-diagram-button',
      '.export-button',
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
      await page.keyboard.press('Tab');
      const focused = page.locator(`${selector}:focus-visible`);
      await expect(focused).toBeVisible();
    }
  });

  test('Escape key closes modals', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Open Create Table modal
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: /add table/i })).toBeVisible();

    // Press Escape to close
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /add table/i })).not.toBeVisible();
  });
});
