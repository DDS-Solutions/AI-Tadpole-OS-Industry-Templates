import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.describe('Swarm Architect real-browser E2E smoke suite', () => {
  test('Guided Setup -> Live Topology -> Archive Inspector -> .zip Export & Import round-trip', async ({ page }) => {
    await page.goto('./');

    // Start Guided Setup
    await page.getByRole('button', { name: /Start guided setup/i }).click();
    await expect(page.getByRole('heading', { name: /Tell us about your business/i })).toBeVisible();

    // Fill business brief
    await page.getByLabel(/Business or Team Name/i).fill('Acme Cloud Ops');
    const industrySelect = page.getByRole('combobox', { name: /Industry Sector/i });
    await expect(industrySelect.locator('option')).not.toHaveCount(1, { timeout: 10_000 });
    await industrySelect.selectOption({ index: 1 });

    const recommendBtn = page.getByRole('button', { name: /Recommend a Team/i });
    await expect(recommendBtn).toBeEnabled({ timeout: 10_000 });
    await recommendBtn.click();

    // Step 2: verify inline Edit opens AgentEditor native <dialog>, then close via Escape
    await page.getByRole('button', { name: /^Edit /i }).first().click();
    const guidedEditorDialog = page.locator('dialog[open]');
    await expect(guidedEditorDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(guidedEditorDialog).toBeHidden();

    // Step 2 -> Step 3: Tools & Approvals
    await page.getByRole('button', { name: /Next: Tools & Approvals/i }).click();

    // Step 3 -> Step 4: Review & Download
    await page.getByRole('button', { name: /Next: Review & Download/i }).click();
    await expect(page.getByRole('heading', { name: /Review your AI team blueprint/i })).toBeVisible();

    // Verify Included Playbooks summary card renders in Guided Review
    await expect(page.getByTestId('guided-playbooks-card')).toBeVisible();

    // Verify Live Swarm Topology renders
    const topology = page.getByTestId('live-swarm-topology');
    await expect(topology).toBeVisible();
    await expect(topology).toContainText(/Root Coordinator|Single Coordinator|Peer Agents/i);

    // Expand Pre-Export Archive File Inspector and verify swarm.json + SHA-256 digest
    const inspector = page.getByTestId('archive-file-inspector');
    await inspector.getByRole('button', { name: /Inspect Generated Archive Files/i }).click();
    await expect(inspector).toContainText(/canonical digest:/i, { timeout: 10_000 });
    await expect(inspector.locator('pre')).toContainText('"content_sha256": "sha256:');

    // Export real .zip download and verify Post-Export Handoff Card appears
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download AI-Tadpole-OS Swarm/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('acme-cloud-ops-swarm.zip');
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const zipBytes = await readFile(downloadPath!);
    expect(zipBytes.byteLength).toBeGreaterThan(200);

    const handoffCard = page.getByTestId('export-handoff-card');
    await expect(handoffCard).toBeVisible();
    await expect(handoffCard).toContainText('Downloaded Swarms');
    await expect(handoffCard).toContainText('acme-cloud-ops-swarm.zip');

    // Re-importing while in Guided mode keeps user in Guided Review (Step 4)
    await page.locator('input[type="file"][aria-label="Import swarm archive"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: zipBytes,
    });
    await expect(page.getByRole('status').filter({ hasText: /SHA-256 verified/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Review your AI team blueprint/i })).toBeVisible();

    // Return home and verify landing-page import opens Advanced Review with topology
    await page.getByRole('button', { name: /Swarm Architect home/i }).click();
    await expect(page.getByRole('heading', { name: /Your vision/i })).toBeVisible();

    await page.locator('input[type="file"][aria-label="Import swarm archive"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/zip',
      buffer: zipBytes,
    });

    await expect(page.getByRole('status').filter({ hasText: /SHA-256 verified/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('live-swarm-topology')).toBeVisible();
  });

  test('Advanced Setup native <dialog> modals (Catalog, AgentEditor, ConfirmDialog)', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('button', { name: /Open advanced setup/i }).click();

    // Navigate to Phase 2: Agents
    await page.getByRole('navigation', { name: /Advanced setup progress/i }).getByRole('button', { name: 'Agents' }).click();
    await expect(page.getByRole('heading', { name: /Phase 2: Agents/i })).toBeVisible();

    // Open CatalogDrawer native <dialog> and close via Escape
    await page.getByRole('button', { name: /Browse Agent Catalog/i }).click();
    const catalogDialog = page.locator('dialog[open]');
    await expect(catalogDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(catalogDialog).toBeHidden();

    // Open AgentEditor native <dialog>, test top-layer HelpTip popover inside the modal, then close modal
    await page.getByRole('button', { name: /Add Custom Agent/i }).click();
    const editorDialog = page.locator('dialog[open]');
    await expect(editorDialog).toBeVisible();

    const supervisorHelpBtn = editorDialog.getByRole('button', { name: /More about Supervisor/i });
    await expect(supervisorHelpBtn).toHaveAttribute('aria-expanded', 'false');
    await supervisorHelpBtn.click();
    const openTip = editorDialog.locator('[popover]:popover-open');
    await expect(openTip).toBeVisible();
    await expect(openTip).toContainText(/Execution DAG Coordinator/i);
    await expect(supervisorHelpBtn).toHaveAttribute('aria-expanded', 'true');

    // First Escape closes only the top-layer HelpTip popover, leaving the parent <dialog> open
    await page.keyboard.press('Escape');
    await expect(openTip).toBeHidden();
    await expect(supervisorHelpBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(editorDialog).toBeVisible();

    // Second Escape closes the parent AgentEditor <dialog>
    await page.keyboard.press('Escape');
    await expect(editorDialog).toBeHidden();

    // Navigate to Phase 5: Validate & Export and test native ConfirmDialog on Restart
    await page.getByRole('navigation', { name: /Advanced setup progress/i }).getByRole('button', { name: 'Validate & Export' }).click();
    await expect(page.getByRole('heading', { name: /Phase 5: Validate & Export/i })).toBeVisible();

    // Ensure no browser window.confirm() fires and native <dialog> ConfirmDialog handles Cancel & Confirm
    let nativeConfirmTriggered = false;
    page.on('dialog', async (d) => {
      nativeConfirmTriggered = true;
      await d.dismiss();
    });

    await page.getByRole('button', { name: /Restart Configuration/i }).click();
    const confirmDialog = page.locator('dialog[open]');
    await expect(confirmDialog).toBeVisible();
    await expect(confirmDialog).toContainText(/Reset this blueprint/i);

    // Cancel preserves current view
    await confirmDialog.getByRole('button', { name: /Keep Blueprint/i }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(page.getByRole('heading', { name: /Phase 5: Validate & Export/i })).toBeVisible();

    // Confirm resets back to home / clean workspace
    await page.getByRole('button', { name: /Restart Configuration/i }).click();
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: /Reset Blueprint/i }).click();
    await expect(confirmDialog).toBeHidden();
    expect(nativeConfirmTriggered).toBe(false);
  });

  test('Template Library loads templates offline from local ./templates-cache/ bundle', async ({ page }) => {
    const remoteGithubRequests: string[] = [];
    await page.route('**/*githubusercontent.com/**', async (route) => {
      remoteGithubRequests.push(route.request().url());
      await route.abort();
    });

    await page.goto('./');
    await page.getByRole('button', { name: /Template library/i }).click();

    // Wait for template list to populate and click the first template card
    const firstTemplate = page.locator('button[aria-pressed]').filter({ hasText: /Starter|Verified/i }).first();
    await expect(firstTemplate).toBeVisible({ timeout: 10_000 });
    await firstTemplate.click();

    // Roster should load immediately from local cache and enable "Load into Swarm Architect"
    const loadBtn = page.getByRole('button', { name: /Load into Swarm Architect/i });
    await expect(loadBtn).toBeEnabled({ timeout: 10_000 });
    expect(remoteGithubRequests).toEqual([]);

    await loadBtn.click();
    await expect(page.getByRole('status').filter({ hasText: /Loaded "/i })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('live-swarm-topology')).toBeVisible();
  });
});
