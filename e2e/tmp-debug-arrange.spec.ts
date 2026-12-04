import { test, expect } from '@playwright/test';

test.describe('debug auto arrange', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
  });

  test('logs viewport and table positions', async ({ page }) => {
    const vp = page.viewportSize();
    console.log('VIEWPORT:', JSON.stringify(vp));

    const wrapper = page.locator('.diagram-canvas-wrapper');
    const wb = await wrapper.boundingBox();
    console.log('WRAPPER:', JSON.stringify(wb));

    await page.getByRole('button', { name: /add a new table/i }).click();
    await page.getByLabel('Table name').fill('users');
    await page.getByRole('button', { name: /Create table/i }).click();
    await page.getByRole('region', { name: 'Table users' }).waitFor();

    await page.getByRole('button', { name: /add a new table/i }).click();
    await page.getByLabel('Table name').fill('orders');
    await page.getByRole('button', { name: /Create table/i }).click();
    await page.getByRole('region', { name: 'Table orders' }).waitFor();

    const usersBefore = await page.getByRole('region', { name: 'Table users' }).boundingBox();
    const ordersBefore = await page.getByRole('region', { name: 'Table orders' }).boundingBox();
    console.log('USERS BEFORE:', JSON.stringify(usersBefore));
    console.log('ORDERS BEFORE:', JSON.stringify(ordersBefore));

    await page.getByRole('button', { name: /Select all tables on the canvas/i }).click();
    await page.getByRole('button', { name: /Auto-arrange selected tables in a grid/i }).click();
    await page.waitForTimeout(500);

    const usersAfter = await page.getByRole('region', { name: 'Table users' }).boundingBox();
    const ordersAfter = await page.getByRole('region', { name: 'Table orders' }).boundingBox();
    console.log('USERS AFTER:', JSON.stringify(usersAfter));
    console.log('ORDERS AFTER:', JSON.stringify(ordersAfter));

    expect(true).toBeTruthy();
  });
});
