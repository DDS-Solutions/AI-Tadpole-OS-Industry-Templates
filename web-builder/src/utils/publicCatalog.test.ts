import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { buildSwarmZip, fetchSwarmDetailsFromRepo, importSwarmArchive } from './fileHelpers';
import { parseAgent } from './archiveValidation';
import type { TemplateItem } from '../types';

const entries: TemplateItem[] = JSON.parse(readFileSync('public/registry.json', 'utf8')).templates;
const templates = entries.filter(entry => !entry.internal);

afterEach(() => vi.restoreAllMocks());

it('keeps model aliases unambiguous on import', () => {
  expect(parseAgent({ model_config: { modelId: 'foo', systemPrompt: 'Review' } }, 'agent')
    .model_config).toMatchObject({ model_id: 'foo', system_prompt: 'Review' });
  for (const slot of ['model_config', 'model_config2', 'model_config3']) {
    expect(() => parseAgent({ [slot]: { system_prompt: 'one', systemPrompt: 'two' } }, 'agent'))
      .toThrow('conflicting system_prompt');
  }
});

it.each(templates)('loads $path offline and preserves its team through ZIP export and import', async entry => {
  const url = `./templates-cache/${entry.path}.json`;
  const json = readFileSync(`public/${url}`, 'utf8');
  const { swarm, workflows } = JSON.parse(json);
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(json));
  const team = await fetchSwarmDetailsFromRepo(entry.path);
  expect(fetchMock).toHaveBeenCalledExactlyOnceWith(url, { signal: undefined });
  expect(team.roster.length).toBe(swarm.roster.length);
  expect(team.workflows.filter(w => !w.isOkfPlaybook)).toHaveLength(Object.keys(workflows).length);
  const zip = await buildSwarmZip({
    name: entry.name, industry: entry.industry, mission: swarm.mission || entry.description,
    size: String(entry.company_size || 25),
  }, team.roster, team.workflows, team.selectedConnectors ?? [], []);
  for (const file of zip.file(/^agents\/.*\.json$/)) {
    const agent = JSON.parse(await file.async('string'));
    for (const slot of [agent.model_config, agent.model_config2, agent.model_config3]) {
      expect(slot.modelId).toBe(slot.model_id);
      expect(slot.maxTurns).toBe(slot.max_turns);
    }
    expect(agent.model_config.systemPrompt).toBe(agent.model_config.system_prompt);
  }
  const result = await importSwarmArchive(await zip.generateAsync({ type: 'uint8array' }));
  expect(result.integrityStatus).toBe('verified');
  expect(result.agents).toHaveLength(team.roster.length);
  for (const agent of team.roster) {
    expect(result.agents.find(a => a.id === agent.id)).toMatchObject({
      prompt: agent.prompt, model: agent.model, requiresOversight: agent.requiresOversight,
    });
  }
});
