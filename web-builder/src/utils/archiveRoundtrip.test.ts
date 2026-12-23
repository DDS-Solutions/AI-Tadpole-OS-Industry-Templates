import { afterEach, describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { validateSwarm } from './validation';
import { buildSwarmDisclosureSummary } from './disclosureSummary';
import {
  buildSwarmZip,
  fetchSwarmDetailsFromRepo,
  importSwarmArchive,
  previewSwarmArchive,
} from './fileHelpers';
import type { Agent, MCPConnector, WorkflowItem } from '../types';

const sampleCompany = {
  name: 'Northstar Ops',
  mission: 'Automate incident triage and release readiness.',
  size: '45',
  industry: 'Technology & SaaS',
};

const sampleCustomConnector: MCPConnector = {
  id: 'mcp-custom-crm',
  name: 'Custom CRM',
  category: 'CRM',
  description: 'HTTP MCP endpoint for CRM lookup',
  version: '1.0.0',
  path: 'mcp-blueprints/custom-crm',
  status: 'reviewed',
  isCustom: true,
  tools: [
    { id: 'custom_crm:lookup_account', name: 'Lookup Account', description: 'Read account', risk: 'read' },
  ],
  config: {
    mcpServers: {
      custom_crm: {
        url: 'https://crm.example.com/mcp',
        headers: {
          Authorization: 'Bearer ${CRM_API_KEY}',
        },
        protocol_version: '2026-07-28',
      },
    },
  },
};

const sampleAgents: Agent[] = [
  {
    id: 'triage-analyst',
    name: 'Triage Analyst',
    role: 'Incident Analyst',
    department: 'Engineering',
    description: 'Triages alerts and looks up customer context.',
    provider: 'google',
    model: 'gemini-2.5-flash',
    prompt: 'Review incoming incidents and gather account context before escalating.',
    skills: ['read_file'],
    workflows: ['incident-triage'],
    mcpTools: ['custom_crm:lookup_account'],
    requiresOversight: false,
    supervisor: 'incident-commander',
    priority: 'normal',
    emoji: '🔍',
  },
  {
    id: 'incident-commander',
    name: 'Incident Commander',
    role: 'Swarm Coordinator',
    department: 'Engineering',
    description: 'Coordinates triage and approves remediation plans.',
    provider: 'openai',
    model: 'gpt-4o',
    prompt: 'Coordinate specialists and require operator review before destructive actions.',
    skills: ['read_file', 'write_file'],
    workflows: ['incident-triage'],
    mcpTools: [],
    requiresOversight: true,
    supervisor: null,
    priority: 'critical',
    emoji: '🛡️',
  },
];

const sampleWorkflows: WorkflowItem[] = [
  {
    id: 'incident-triage',
    name: 'Incident Triage',
    description: '## Step 1: Classify\n\nInspect alert metadata.\n\n## Step 2: Escalate\n\nNotify coordinator.',
    isOkfPlaybook: false,
  },
  {
    id: 'sla-playbook',
    name: 'SLA Escalation Playbook',
    description: 'Plain text SLA guide without explicit markdown headings.',
    isOkfPlaybook: true,
    topic: 'incident-response',
    conceptType: 'playbook',
    tags: 'sla, oncall',
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Archive round-trip, preview, and AI-TadPole-OS alignment', () => {
  it.each(['read', 'write', 'execute'] as const)('retains custom %s permissions with stable tool IDs', async risk => {
    const tool = { ...sampleCustomConnector.tools![0], name: 'Renamed action', risk };
    const connector = { ...sampleCustomConnector, tools: [tool] };
    const zip = await buildSwarmZip(sampleCompany, sampleAgents, sampleWorkflows, [connector.id], [connector]);
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const result = await importSwarmArchive(bytes, [sampleCustomConnector]);
    expect(result.integrityStatus).toBe('verified');
    expect(result.importedConnectors[0].tools).toMatchObject([{ id: tool.id, name: tool.name, risk }]);
    const analyst = result.agents.find(a => a.id === 'triage-analyst')!;
    expect(analyst.requiresOversight).toBe(risk !== 'read');
    const withoutApproval = { ...analyst, requiresOversight: false };
    const summary = buildSwarmDisclosureSummary([withoutApproval], result.selectedConnectors, result.importedConnectors);
    expect(summary.oversightAgents).toEqual(risk === 'read' ? [] : [analyst.name]);
    const issues = validateSwarm(
      { ...sampleCompany, description: '', industryCode: '', industryPath: '' },
      [withoutApproval], result.workflows, result.selectedConnectors, result.importedConnectors,
    );
    expect(issues.some(i => i.id.startsWith('agent-mcp-oversight-required'))).toBe(risk !== 'read');
  });

  it('keeps stricter permissions when the local registry describes a write tool as read', async () => {
    const registered = { ...sampleCustomConnector, isCustom: false };
    const connector = { ...sampleCustomConnector, tools: [{ ...sampleCustomConnector.tools![0], risk: 'write' as const }] };
    const zip = await buildSwarmZip(sampleCompany, sampleAgents, sampleWorkflows, [connector.id], [connector]);
    const result = await importSwarmArchive(await zip.generateAsync({ type: 'uint8array' }), [registered]);
    expect(result.importedConnectors[0].tools![0].risk).toBe('write');
    expect(result.importedConnectors[0].config).toEqual(registered.config);
    expect(result.warnings.join(' ')).toContain('stricter oversight');
    expect(registered.tools![0].risk).toBe('read');
  });

  it('requires oversight for legacy tools without risk metadata, without inventing read grants', async () => {
    const zip = new JSZip();
    zip.file('swarm.json', JSON.stringify({ name: 'Legacy', roster: [{ id: 'operator' }] }));
    zip.file('agents/operator.json', JSON.stringify({ id: 'operator', mcp_tools: ['mcp__demo__run'] }));
    zip.file('mcps.json', JSON.stringify({ mcpServers: { demo: { url: 'https://example.org' } } }));
    const result = await importSwarmArchive(await zip.generateAsync({ type: 'uint8array' }));
    expect(result.importedConnectors[0].tools).toMatchObject([{ id: 'demo:run', risk: 'unknown' }]);
    expect(result.warnings.join(' ')).toMatch(/oversight/i);
    const issues = validateSwarm(
      { ...sampleCompany, description: '', industryCode: '', industryPath: '' },
      result.agents, [], result.selectedConnectors, result.importedConnectors,
    );
    expect(issues.some(i => i.id.startsWith('agent-mcp-oversight-required') && i.severity === 'error')).toBe(true);
  });

  it.each([
    ['swarm.json', { description: 42 }, 'description'],
    ['swarm.json', { roster: [null] }, 'roster'],
    ['agents/operator.json', { skills: [42] }, 'skills'],
    ['agents/operator.json', { model_config: { system_prompt: {} } }, 'system_prompt'],
    ['agents/operator.json', { mcp_tools: [false] }, 'mcp_tools'],
    ['mcps.json', { mcpServers: { demo: { env: { VAR: [] } } } }, 'env.VAR'],
    ['mcps.json', { mcpServers: { demo: { args: [{}] } } }, 'args'],
  ] as const)('rejects malformed %s values before loading them into the workspace', async (path, data, field) => {
    const zip = new JSZip();
    zip.file('swarm.json', '{"name":"Example"}');
    zip.file(path, JSON.stringify(data));
    await expect(importSwarmArchive(await zip.generateAsync({ type: 'uint8array' }))).rejects.toThrow(field);
  });

  it('round-trips a built .zip archive with verified SHA-256 digest, agents, playbooks, and MCPs', async () => {
    const zip = await buildSwarmZip(
      sampleCompany,
      sampleAgents,
      sampleWorkflows,
      ['mcp-custom-crm'],
      [sampleCustomConnector],
    );
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const imported = await importSwarmArchive(bytes, []);
    expect(imported.integrityStatus).toBe('verified');
    expect(imported.warnings).toEqual([]);
    expect(imported.companyInfo.name).toBe('Northstar Ops');
    expect(imported.companyInfo.size).toBe('45');
    expect(imported.companyInfo.industry).toBe('Technology & SaaS');

    expect(imported.agents).toHaveLength(2);
    const analyst = imported.agents.find(a => a.id === 'triage-analyst');
    const commander = imported.agents.find(a => a.id === 'incident-commander');
    expect(analyst?.supervisor).toBe('incident-commander');
    expect(analyst?.mcpTools).toEqual(['custom_crm:lookup_account']);
    expect(commander?.supervisor).toBeNull();
    expect(commander?.priority).toBe('critical');
    expect(commander?.requiresOversight).toBe(true);

    const standardWf = imported.workflows.find(w => !w.isOkfPlaybook);
    const okfWf = imported.workflows.find(w => w.isOkfPlaybook);
    expect(standardWf?.name).toBe('Incident Triage');
    expect(okfWf?.name).toBe('SLA Escalation Playbook');
    expect(okfWf?.tags).toBe('sla, oncall');

    // Unknown MCP server should be synthesized as a custom connector and selected
    expect(imported.importedConnectors).toHaveLength(1);
    expect(imported.importedConnectors[0].name).toBe('custom_crm');
    expect(imported.selectedConnectors).toContain(imported.importedConnectors[0].id);
  });

  it('orders root coordinator first in agents/ ZIP entries while preserving swarm.roster order', async () => {
    const zip = await buildSwarmZip(sampleCompany, sampleAgents, sampleWorkflows, [], []);

    const agentEntryOrder = Object.keys(zip.files).filter(
      name => name.startsWith('agents/') && name.endsWith('.json'),
    );
    // incident-commander is at index 1 in sampleAgents, but is the root coordinator (supervisor: null),
    // so AI-TadPole-OS local .zip import picks it first as alphaId = collaboratorIds[0]
    expect(agentEntryOrder[0]).toBe('agents/incident-commander.json');

    const swarmJson = JSON.parse(await zip.file('swarm.json')!.async('string'));
    expect(swarmJson.roster.map((r: { id: string }) => r.id)).toEqual([
      'triage-analyst',
      'incident-commander',
    ]);
  });

  it('ensures OKF knowledge/*.md contains a ## heading for AI-TadPole-OS workflow parser fallback', async () => {
    const zip = await buildSwarmZip(sampleCompany, sampleAgents, sampleWorkflows, [], []);
    const kbFile = zip.file('knowledge/sla_playbook.md');
    expect(kbFile).toBeTruthy();
    const markdown = await kbFile!.async('string');
    expect(markdown).toMatch(/^#{2,3}\s+\S/m);
  });

  it('flags tampered archives with integrityStatus mismatch and warning', async () => {
    const zip = await buildSwarmZip(sampleCompany, sampleAgents, sampleWorkflows, [], []);
    zip.file('agents/triage-analyst.json', JSON.stringify({ id: 'triage-analyst', name: 'Tampered' }));
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const imported = await importSwarmArchive(bytes, []);
    expect(imported.integrityStatus).toBe('mismatch');
    expect(imported.warnings.some(w => w.includes('content_sha256'))).toBe(true);
  });

  it('rejects zip-slip path traversal entries in raw archives and roster paths', async () => {
    const evilZip = new JSZip();
    evilZip.file('swarm.json', JSON.stringify({ name: 'Evil', roster: [] }));
    evilZip.file('xx/escape.txt', 'nope');
    const bytes = await evilZip.generateAsync({ type: 'uint8array' });

    // Patch raw ZIP entry headers from "xx/escape.txt" to "../escape.txt" (same byte length)
    const needle = new TextEncoder().encode('xx/escape.txt');
    const replacement = new TextEncoder().encode('../escape.txt');
    for (let i = 0; i <= bytes.length - needle.length; i++) {
      let match = true;
      for (let j = 0; j < needle.length; j++) {
        if (bytes[i + j] !== needle[j]) {
          match = false;
          break;
        }
      }
      if (match) {
        bytes.set(replacement, i);
      }
    }

    await expect(importSwarmArchive(bytes, [])).rejects.toThrow(/Unsafe repository path/i);

    const badRosterZip = new JSZip();
    badRosterZip.file('swarm.json', JSON.stringify({
      name: 'Bad Roster',
      roster: [{ id: 'evil', path: '../outside.json' }],
    }));
    const badRosterBytes = await badRosterZip.generateAsync({ type: 'uint8array' });
    await expect(importSwarmArchive(badRosterBytes, [])).rejects.toThrow(/Unsafe repository path/i);
  });

  it('imports standalone swarm.json as unsigned with warning', async () => {
    const payload = new TextEncoder().encode(JSON.stringify({
      name: 'Standalone Blueprint Swarm',
      description: 'Quick JSON blueprint',
      industry: 'Technology & SaaS',
      company_size: 12,
      roster: [],
    }));
    const imported = await importSwarmArchive(payload, []);
    expect(imported.integrityStatus).toBe('unsigned');
    expect(imported.companyInfo.name).toBe('Standalone Blueprint');
    expect(imported.warnings.some(w => w.includes('standalone swarm.json'))).toBe(true);
  });

  it('builds an archive preview with swarm.json first and canonical contentSha256', async () => {
    const preview = await previewSwarmArchive(
      sampleCompany,
      sampleAgents,
      sampleWorkflows,
      ['mcp-custom-crm'],
      [sampleCustomConnector],
    );
    expect(preview.files[0].path).toBe('swarm.json');
    expect(preview.contentSha256).toMatch(/^sha256:[a-f0-9]{64}$/);
    const paths = preview.files.map(f => f.path);
    expect(paths).toContain('mcps.json');
    expect(paths).toContain('agents/incident-commander.json');
    expect(paths).toContain('knowledge/sla_playbook.md');
  });

  it('loads templates from local ./templates-cache/ first without remote GitHub calls', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({
        swarm: {
          id: 'demo-swarm',
          name: 'Demo Swarm',
          roster: [{ id: 'lead', path: 'agents/lead.json', role: 'Lead', supervisor: null, priority: 'critical' }],
          global_workflows: ['workflows/run.md'],
        },
        agents: {
          'agents/lead.json': {
            id: 'lead',
            name: 'Lead',
            role: 'Lead',
            model_config: { provider: 'google', model_id: 'gemini-2.5-flash', system_prompt: 'Lead the team.' },
            skills: ['read_file'],
          },
        },
        workflows: {
          'workflows/run.md': '# Workflow: Run\n\n## Step 1\n\nExecute.',
        },
        mcps: { mcpServers: {} },
        knowledge: [],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );

    const details = await fetchSwarmDetailsFromRepo('swarms/demo-swarm');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe('./templates-cache/swarms/demo-swarm.json');
    expect(details.roster).toHaveLength(1);
    expect(details.roster[0].id).toBe('lead');
    expect(details.workflows).toHaveLength(1);
  });

  it('falls back to raw.githubusercontent.com when local template cache returns 404', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('./templates-cache/')) {
        return new Response('Not found', { status: 404 });
      }
      if (url.endsWith('/swarm.json')) {
        return new Response(JSON.stringify({
          id: 'remote-swarm',
          roster: [{ id: 'lead', path: 'agents/lead.json', supervisor: null, priority: 'critical' }],
          global_workflows: [],
        }), { status: 200 });
      }
      if (url.endsWith('/agents/lead.json')) {
        return new Response(JSON.stringify({
          id: 'lead',
          name: 'Remote Lead',
          role: 'Lead',
          model_config: { provider: 'google', model_id: 'gemini-2.5-flash', system_prompt: 'Coordinate.' },
          skills: ['read_file'],
        }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    });

    const details = await fetchSwarmDetailsFromRepo('swarms/remote-swarm');
    expect(details.roster).toHaveLength(1);
    expect(details.roster[0].name).toBe('Remote Lead');
    expect(fetchMock.mock.calls.some(call => String(call[0]).includes('raw.githubusercontent.com'))).toBe(true);
  });
});
