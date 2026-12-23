import { expect, test, type Page } from '@playwright/test';

async function openAdvanced(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: /open advanced setup/i }).click();
  await expect(page.getByLabel('Company / Swarm Name')).toBeVisible();
}

function phase(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Advanced setup progress' })
    .getByRole('button', { name, exact: true });
}

test('Advanced suggestions load on the first visit and survive workflow removal', async ({ page }) => {
  await openAdvanced(page);
  await page.getByLabel('Company / Swarm Name').fill('Example');
  await page.getByLabel('Industry / Sector').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'AI Suggest' }).click();
  await expect(page.getByLabel('Mission Objective')).not.toHaveValue('');
  await expect(page.getByRole('status').filter({ hasText: 'Suggested' })).toBeVisible();
  await phase(page, 'Workflows').click();
  const titles = page.getByLabel('Workflow title');
  await expect(titles.first()).toBeVisible();
  const count = await titles.count();
  await page.getByRole('button', { name: /^Remove / }).first().click();
  await expect(titles).toHaveCount(count - 1);
  await phase(page, 'Validate & Export').click();
  await expect(page.getByRole('button', { name: /Export Swarm Archive/i })).toBeEnabled();
});

test('Cancel and Escape discard a new specialist, Save adds it once', async ({ page }) => {
  await openAdvanced(page);
  await phase(page, 'Agents').click();
  const add = page.getByRole('button', { name: /Add Custom Agent/i });
  const dialog = page.getByRole('dialog');
  const configure = page.getByRole('button', { name: /^Configure / });
  await add.click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(configure).toHaveCount(0);
  await add.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(configure).toHaveCount(0);
  await add.click();
  await dialog.getByLabel('Agent Name').fill('Specialist');
  await dialog.getByRole('button', { name: 'Save Configuration' }).click();
  await expect(configure).toHaveCount(1);
  await expect(configure).toHaveAccessibleName('Configure Specialist');
});

test('renaming a guided specialist preserves the automatic root and assignments', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Start guided setup/i }).click();
  await page.getByLabel(/Business or Team Name/i).fill('Example');
  await page.getByRole('combobox', { name: /Industry Sector/i }).selectOption({ index: 1 });
  await page.getByRole('button', { name: /Recommend a Team/i }).click();
  const edit = page.getByRole('button', { name: /^Edit / });
  await expect(edit.nth(1)).toBeVisible();
  const lead = (await edit.first().getAttribute('aria-label'))!.slice(5);
  await edit.nth(1).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('group', { name: 'Assigned workflows' }).getByRole('checkbox').first()).toBeVisible();
  await dialog.getByLabel('Agent Name').fill('Renamed Specialist');
  await dialog.getByRole('button', { name: 'Save Configuration' }).click();
  await page.getByRole('button', { name: 'Advanced Setup', exact: true }).click();
  await phase(page, 'Validate & Export').click();
  const topology = page.getByTestId('live-swarm-topology');
  await expect(topology.getByRole('listitem').first()).toContainText(lead);
  await expect(topology.getByRole('listitem').filter({ hasText: 'Renamed Specialist' })).toContainText('reports to ' + lead);
});

test('preview edits stay out of the draft and registry until explicitly loaded', async ({ page }) => {
  await openAdvanced(page);
  const name = page.getByLabel('Company / Swarm Name');
  await name.fill('Original');
  await page.getByLabel('What does your company do?').fill('Original description');
  const browse = page.getByRole('button', { name: 'Browse industry templates' });
  await browse.click();
  const first = page.getByRole('region', { name: 'Industry template library' }).locator('button[aria-pressed]').first();
  await first.click();
  const preview = page.getByLabel('Template name', { exact: true });
  await preview.fill('Preview only');
  await page.getByLabel('Template description').fill('Draft preview description');
  await expect(first).not.toContainText('Preview only');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(name).toHaveValue('Original');
  await expect(page.getByLabel('What does your company do?')).toHaveValue('Original description');
  await browse.click();
  await expect(first).toBeVisible();
  await expect(preview).toHaveCount(0);
  await first.click();
  await preview.fill('Intentional change');
  await page.getByRole('button', { name: /Load into Swarm Architect/i }).click();
  await phase(page, 'Identity').click();
  await expect(name).toHaveValue('Intentional change');
});

test('connector edits persist the primary tool name and risk', async ({ page }) => {
  await openAdvanced(page);
  await phase(page, 'Connections').click();
  await page.getByRole('button', { name: /Add custom blueprint/i }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Connector Name').fill('Demo connector');
  await dialog.getByLabel(/Blueprint Path/).fill('mcp-blueprints/demo');
  await dialog.getByLabel('Remote Streamable MCP URL', { exact: true }).fill('https://example.org/mcp');
  const save = dialog.getByRole('button', { name: 'Save Connector' });
  await save.click();
  const edit = page.getByRole('button', { name: 'Edit Demo connector' });
  await edit.click();
  await dialog.getByLabel('Primary Tool Risk').selectOption('write');
  await dialog.getByLabel('Primary Tool Name').fill('Update records');
  await save.click();
  await expect(page.getByRole('list', { name: 'Tool permissions for Demo connector' })).toContainText('Update records · write');
  await edit.click();
  await expect(dialog.getByLabel('Primary Tool Risk')).toHaveValue('write');
  await expect(dialog.getByLabel('Primary Tool Name')).toHaveValue('Update records');
});

test('import errors and warnings are distinct and malformed input leaves the draft intact', async ({ page }) => {
  await page.goto('./');
  const upload = (description: unknown) => page.locator('input[type=file]').setInputFiles({
    name: 'swarm.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ name: 'Example', description })),
  });
  const notice = page.getByRole('alert').filter({ hasText: /Import/i });
  await upload(42);
  await expect(notice).toHaveAttribute('data-tone', 'error');
  await expect(notice).toContainText('Import failed');
  await openAdvanced(page);
  await page.getByLabel('Company / Swarm Name').fill('Keep me');
  await upload({});
  await expect(notice).toHaveAttribute('data-tone', 'error');
  await expect(page.getByLabel('Company / Swarm Name')).toHaveValue('Keep me');
  await upload('Imported mission');
  await expect(notice).toHaveAttribute('data-tone', 'warning');
  await expect(notice).toContainText('standalone swarm.json');
  await expect(notice).not.toContainText('Export Blocked');
  await notice.getByRole('button', { name: 'Dismiss notification' }).click();
  await expect(notice).toBeHidden();
});

test('mobile navigation keeps all five labels on one row inside their targets', async ({ page }, testInfo) => {
  await openAdvanced(page);
  const nav = page.getByRole('navigation', { name: 'Advanced setup progress' });
  for (const width of [320, 360, 390, 481, 768]) {
    await page.setViewportSize({ width, height: 800 });
    const labels = await nav.getByRole('button').evaluateAll(buttons => buttons.map(button => {
      const text = button.querySelector('span')!.getBoundingClientRect();
      const target = button.getBoundingClientRect();
      return { fits: text.left >= target.left && text.right <= target.right, top: text.top, height: target.height };
    }));
    expect(labels).toHaveLength(5);
    expect(labels.every(l => l.fits && l.top === labels[0].top && l.height >= 44)).toBe(true);
    if (width === 320) await nav.screenshot({ path: testInfo.outputPath('mobile-navigation.png') });
  }
  await phase(page, 'Validate & Export').click();
  await expect(phase(page, 'Validate & Export')).toHaveAttribute('aria-current', 'step');
});
