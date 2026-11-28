import { test, expect } from '@playwright/test';

test.debug('debug dialog appearance', async ({ page }) => {
  await page.goto('/');

  // Add a table to make the diagram dirty.
  await page.getByRole('button', { name: /Add a new table to the canvas/i }).click();
  await page.getByLabel('Table name').fill('users');
  await page.getByRole('button', { name: /create table/i }).click();

  // The table should be visible on the canvas.
  await expect(page.getByText('users')).toBeVisible();

  // Check how many dialog elements exist BEFORE clicking New Diagram
  const dialogsBefore = page.locator('[role="dialog"]');
  console.log(`Dialogs before New Diagram click: ${await dialogsBefore.count()}`);

  // Click "New Diagram"
  await page.getByRole('button', { name: /Create a new empty diagram/i }).click();

  // Wait a bit for React to render
  await page.waitForTimeout(500);

  // Check how many dialog elements exist AFTER clicking New Diagram
  const dialogsAfter = page.locator('[role="dialog"]');
  const countAfter = await dialogsAfter.count();
  console.log(`Dialogs after New Diagram click: ${countAfter}`);

  // Print the page HTML to see what's there
  const html = await page.content();
  console.log('PAGE HTML (first 5000 chars):');
  console.log(html.substring(0, 5000));

  // Check if dialog is visible
  if (countAfter > 0) {
    await expect(dialogsAfter.first()).toBeVisible();
  } else {
    console.log('NO DIALOG FOUND - listing all elements with role:');
    const allRoles = await page.evaluate(() => {
      const elements = document.querySelectorAll('[role]');
      return Array.from(elements).map(el => el.getAttribute('role'));
    });
    console.log('All roles on page:', allRoles);
  }
});
