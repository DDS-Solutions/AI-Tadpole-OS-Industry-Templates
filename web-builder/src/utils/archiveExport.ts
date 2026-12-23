import type JSZip from 'jszip';
import type { Agent, MCPConfig, MCPConnector, MCPServerConfig, WorkflowItem } from '../types';
import { isValidMcpGrant, normalizeMcpGrant } from './mcpGrants';
import { safeFileId } from './agentHelpers';
import { inferProvider, resolveCanonicalIndustry } from './validation';
import { VALID_RUNTIME_CAPABILITIES, DANGEROUS_SKILL_SET as DANGEROUS_SKILLS } from '../constants/capabilities';
import { DEFAULT_MODEL_SLOTS, LEGACY_SKILL_LIST } from '../constants/_generatedContract';
import { computeArchiveDigest, sha256Hex } from './archiveDigest';
import { safeRepoPath, type SwarmCompanyInfo } from './archiveShared';

const CONNECTOR_ASSET_BASE = '.';

// The registry reads snake_case. Rust ModelConfig deserializes camelCase inside each slot.
function wireSlot<T extends { model_id: string; max_turns: number; system_prompt?: string }>(slot: T) {
  return { ...slot, modelId: slot.model_id, maxTurns: slot.max_turns, systemPrompt: slot.system_prompt };
}
const LEGACY_SKILLS = new Set<string>(LEGACY_SKILL_LIST);

const validatedSkills = (skills: string[] | undefined): string[] => {
  const normalized = Array.from(new Set((skills || ['read_file']).map(skill => skill.trim()).filter(Boolean)));
  const legacy = normalized.find(skill => LEGACY_SKILLS.has(skill));
  if (legacy) throw new Error(`Replace legacy capability "${legacy}" with a AI-Tadpole-OS runtime tool ID.`);
  for (const skill of normalized) {
    if (!VALID_RUNTIME_CAPABILITIES.has(skill)) {
      throw new Error(`Unrecognized capability "${skill}". Use recognized tool IDs.`);
    }
  }
  if (normalized.includes('execute_shell') && !normalized.some(skill => skill === 'shell' || skill === 'terminal')) {
    throw new Error('execute_shell requires the shell or terminal capability marker.');
  }
  return normalized;
};

const workflowMarkdown = (workflow: WorkflowItem): string => {
  const body = workflow.description.trim();
  const executableBody = /^#{2,3}\s+\S/m.test(body)
    ? body
    : `## Step 1: Execution\n\n${body || 'Execute this workflow according to the swarm mission.'}`;
  return `# Workflow: ${workflow.name}\n\n${executableBody}\n`;
};

const responseOrThrow = async (url: string, label: string): Promise<Response> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch ${label} (${response.status}).`);
  return response;
};

const loadConnectorAssets = async (
  zip: JSZip,
  connector: MCPConnector,
): Promise<MCPConfig> => {
  const connectorPath = safeRepoPath(connector.path);
  const config = connector.config || await (
    await responseOrThrow(`${CONNECTOR_ASSET_BASE}/${connectorPath}/mcps.json`, `${connector.name} MCP configuration`)
  ).json() as MCPConfig;
  if (!config || typeof config !== 'object' || !config.mcpServers || typeof config.mcpServers !== 'object') {
    throw new Error(`${connector.name} does not provide a valid mcpServers configuration.`);
  }

  const connectorId = safeFileId(connector.id);
  const installedServerPath = `execution/${connectorId}-server.py`;
  const archiveServerPath = `skills/${connectorId}-server.py`;
  const rewritten: Record<string, MCPServerConfig> = {};
  let needsServerSource = false;

  for (const [serverName, server] of Object.entries(config.mcpServers)) {
    if (!server || typeof server !== 'object') {
      throw new Error(`MCP server "${serverName}" is invalid.`);
    }
    if (!server.command && !server.url) {
      throw new Error(`MCP server "${serverName}" must specify either "command" or "url".`);
    }
    if (server.command) {
      if (!Array.isArray(server.args)) {
        throw new Error(`MCP server "${serverName}" is missing a valid arguments array.`);
      }
      const args = server.args.map(arg => {
        if (arg === 'server.py' || arg === './server.py') {
          needsServerSource = true;
          return installedServerPath;
        }
        return arg;
      });
      rewritten[serverName] = { ...server, args };
    } else {
      rewritten[serverName] = { ...server };
    }
  }

  if (needsServerSource) {
    const source = await (
      await responseOrThrow(`${CONNECTOR_ASSET_BASE}/${connectorPath}/server.py`, `${connector.name} server source`)
    ).text();
    if (connector.integrity_hash && connector.integrity_hash.trim() !== '') {
      const actualHex = await sha256Hex(new TextEncoder().encode(source));
      const actualDigest = `sha256:${actualHex}`;
      if (actualDigest !== connector.integrity_hash.toLowerCase()) {
        throw new Error(
          `Integrity verification failed for connector "${connector.name}": expected ${connector.integrity_hash}, got ${actualDigest}.`,
        );
      }
    }
    zip.file(archiveServerPath, source);
  }
  return { mcpServers: rewritten };
};

export const buildSwarmZip = async (
  companyInfo: SwarmCompanyInfo,
  agents: Agent[],
  workflows: WorkflowItem[],
  selectedConnectors: string[],
  mcpCatalog: MCPConnector[],
): Promise<JSZip> => {
  if (!companyInfo.name || !companyInfo.name.trim()) {
    throw new Error('Archive validation failed: company or swarm name is required.');
  }
  if (!companyInfo.industry || !companyInfo.industry.trim()) {
    throw new Error('Archive validation failed: industry sector is required.');
  }
  if (!companyInfo.mission || !companyInfo.mission.trim()) {
    throw new Error('Archive validation failed: swarm mission is required.');
  }
  if (agents.length === 0) {
    throw new Error('Archive validation failed: at least one specialist agent is required.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const agentIds = new Set<string>();
  const workflowIds = new Set<string>();

  for (const agent of agents) {
    const id = safeFileId(agent.id);
    if (id.length > 64) {
      throw new Error(`Agent ID "${id}" exceeds maximum length of 64 characters.`);
    }
    if (agentIds.has(id)) {
      throw new Error(`Agent IDs collide: "${id}".`);
    }
    agentIds.add(id);
  }

  const standardWorkflows = workflows.filter(workflow => !workflow.isOkfPlaybook);
  const okfPlaybooks = workflows.filter(workflow => workflow.isOkfPlaybook);
  const okfIds = new Set(okfPlaybooks.map(wf => safeFileId(wf.id)));

  for (const workflow of standardWorkflows) {
    const workflowId = safeFileId(workflow.id);
    if (workflowIds.has(workflowId)) {
      throw new Error(`Workflow IDs collide: "${workflowId}".`);
    }
    workflowIds.add(workflowId);
  }

  const parsedSize = Number.parseInt(companyInfo.size, 10);
  const companySize = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 25;
  const canonicalIndustry = resolveCanonicalIndustry(companyInfo.industry) || companyInfo.industry.trim();

  const normalizedAgentIds = agents.map(a => safeFileId(a.id));
  const explicitNullRootIdx = agents.findIndex(a => a.supervisor === null);
  const criticalUnassignedRootIdx = agents.findIndex(a => a.supervisor === undefined && a.priority === 'critical');
  const firstUnassignedIdx = agents.findIndex(a => a.supervisor === undefined);
  const rootIdx = explicitNullRootIdx >= 0
    ? explicitNullRootIdx
    : criticalUnassignedRootIdx >= 0
    ? criticalUnassignedRootIdx
    : firstUnassignedIdx >= 0
    ? firstUnassignedIdx
    : 0;
  const defaultRootId = normalizedAgentIds[rootIdx];
  const roster = agents.map((agent, index) => {
    const id = normalizedAgentIds[index];
    const hasExplicitSupervisor = agent.supervisor !== undefined;
    const supervisor = hasExplicitSupervisor
      ? (typeof agent.supervisor === 'string' && agent.supervisor.trim() ? safeFileId(agent.supervisor) : null)
      : (id === defaultRootId ? null : defaultRootId);
    const priority = agent.priority || (supervisor === null ? 'critical' : 'normal');
    return {
      id,
      path: `agents/${id}.json`,
      supervisor,
      priority,
    };
  });

  const isFlatPeerSwarm = roster.length > 1 && roster.every(r => r.supervisor === null);
  const swarmJson: Record<string, unknown> = {
    $schema: 'https://tadpoleos.dev/schemas/swarm-v1.json',
    id: safeFileId(companyInfo.name),
    name: `${companyInfo.name} Swarm`,
    version: '1.0.0',
    author: companyInfo.name.trim(),
    description: companyInfo.mission.trim(),
    industry: canonicalIndustry,
    maturity: 'starter',
    tags: companyInfo.goals || [],
    company_size: companySize,
    ...(isFlatPeerSwarm ? { flat_peer_swarm: true } : {}),
    defaults: {
      provider: DEFAULT_MODEL_SLOTS.primary.provider,
      model: DEFAULT_MODEL_SLOTS.primary.model_id,
      temperature: DEFAULT_MODEL_SLOTS.primary.temperature,
      model_config: wireSlot(DEFAULT_MODEL_SLOTS.primary),
      model_config2: wireSlot(DEFAULT_MODEL_SLOTS.planning),
      model_config3: wireSlot(DEFAULT_MODEL_SLOTS.execution),
    },
    roster,
    global_workflows: standardWorkflows.map(workflow => `workflows/${safeFileId(workflow.id)}.md`),
    required_mcps: 'mcps.json',
  };

  if (selectedConnectors.length > 0) {
    swarmJson.connector_ids = selectedConnectors.map(safeFileId);
  }

  const toolRiskMap = new Map<string, string>();
  for (const connector of mcpCatalog) {
    if (!selectedConnectors.includes(connector.id)) continue;
    for (const tool of connector.tools || []) {
      toolRiskMap.set(normalizeMcpGrant(tool.id), tool.risk);
    }
  }

  const agentsFolder = zip.folder('agents');
  // Emit root coordinator first inside agents/ so AI-TadPole-OS local ZIP import
  // (which selects localAssets.agents[0] as cluster alpha_id) always picks the root coordinator.
  const orderedAgents = agents
    .map((agent, index) => ({ agent, id: normalizedAgentIds[index] }))
    .sort((a, b) => (a.id === defaultRootId ? -1 : b.id === defaultRootId ? 1 : 0));

  for (const { agent, id } of orderedAgents) {
    const modelId = agent.model || DEFAULT_MODEL_SLOTS.primary.model_id;
    const agentWorkflows = (agent.workflows || []).map(safeFileId);

    const okfRef = agentWorkflows.find(wfId => okfIds.has(wfId));
    if (okfRef) {
      throw new Error(`Agent "${agent.name}" references OKF playbook "${okfRef}" as an executable workflow.`);
    }

    const missingWorkflow = agentWorkflows.find(workflowId => !workflowIds.has(workflowId));
    if (missingWorkflow) {
      throw new Error(`${agent.name} references missing workflow "${missingWorkflow}".`);
    }
    const skills = validatedSkills(agent.skills);

    const canonicalGrants: string[] = [];
    for (const rawGrant of agent.mcpTools || []) {
      const grant = rawGrant.trim();
      if (!grant) continue;
      if (grant.endsWith(':*') || grant === '*') {
        throw new Error(`Agent "${agent.name}" contains wildcard MCP grant "${grant}". Wildcards are prohibited.`);
      }
      if (!isValidMcpGrant(grant)) {
        throw new Error(`Agent "${agent.name}" contains invalid MCP grant "${grant}". Expected server:tool or mcp__server__tool format.`);
      }
      canonicalGrants.push(normalizeMcpGrant(grant));
    }

    const hasMutatingToolGrant = canonicalGrants.some(grant => toolRiskMap.has(grant) && toolRiskMap.get(grant) !== 'read');

    const payload = {
      id,
      name: agent.name.trim(),
      role: agent.role.trim(),
      department: (agent.department || 'Operations').trim(),
      description: (agent.description || `${agent.role} agent`).trim(),
      status: 'idle',
      model_config: wireSlot({
        provider: agent.provider || inferProvider(modelId),
        model_id: modelId,
        system_prompt: agent.prompt.trim(),
        temperature: DEFAULT_MODEL_SLOTS.primary.temperature,
        max_turns: DEFAULT_MODEL_SLOTS.primary.max_turns,
      }),
      model_config2: wireSlot(DEFAULT_MODEL_SLOTS.planning),
      model_config3: wireSlot(DEFAULT_MODEL_SLOTS.execution),
      skills,
      workflows: agentWorkflows,
      mcp_tools: Array.from(new Set(canonicalGrants)),
      requires_oversight: Boolean(
        agent.requiresOversight
        || skills.some(skill => DANGEROUS_SKILLS.has(skill))
        || hasMutatingToolGrant
      ),
    };
    if (!payload.name || !payload.role || !payload.department || !payload.description || !payload.model_config.system_prompt) {
      throw new Error(`${agent.name || agent.id} is missing required agent metadata.`);
    }
    if (payload.model_config.system_prompt.length > 800) {
      throw new Error(`${agent.name} has a system prompt longer than 800 characters.`);
    }
    agentsFolder?.file(`${id}.json`, JSON.stringify(payload, null, 2));
  }

  const workflowsFolder = zip.folder('workflows');
  for (const workflow of standardWorkflows) {
    workflowsFolder?.file(`${safeFileId(workflow.id)}.md`, workflowMarkdown(workflow));
  }

  const mergedMcpConfig: MCPConfig = { mcpServers: {} };
  const lockedConnectors: Array<Record<string, unknown>> = [];

  for (const connectorId of selectedConnectors) {
    const connector = mcpCatalog.find(candidate => candidate.id === connectorId);
    if (!connector) throw new Error(`Selected connector "${connectorId}" is not in the catalog.`);
    const connectorConfig = await loadConnectorAssets(zip, connector);
    for (const [serverName, server] of Object.entries(connectorConfig.mcpServers)) {
      if (mergedMcpConfig.mcpServers[serverName]) {
        throw new Error(`MCP server name collision: "${serverName}".`);
      }
      mergedMcpConfig.mcpServers[serverName] = server;
    }
    lockedConnectors.push({
      id: connector.id,
      name: connector.name,
      version: connector.version || '1.0.0',
      integrity_hash: connector.integrity_hash || null,
      dependency_provenance: connector.dependency_provenance || [],
      tools: connector.tools?.map(({ id, name, risk }) => ({ id, name, risk })),
    });
  }
  zip.file('mcps.json', JSON.stringify(mergedMcpConfig, null, 2));

  if (selectedConnectors.length > 0) {
    const connectorLock = {
      version: '1.0.0',
      generated_at: new Date().toISOString(),
      connectors: lockedConnectors,
    };
    zip.file('connector-lock.json', JSON.stringify(connectorLock, null, 2));
  }

  if (okfPlaybooks.length > 0) {
    const knowledgeJson = okfPlaybooks.map(workflow => {
      const parsedTags = workflow.tags
        ? workflow.tags.split(',').map(t => t.trim()).filter(Boolean)
        : [];
      const fallbackTag = companyInfo.industry.trim().toLowerCase() || 'general';
      return {
        title: workflow.name,
        description: workflow.description.slice(0, 200),
        topic: workflow.topic?.trim() || companyInfo.industry.toLowerCase() || 'general',
        concept_type: workflow.conceptType || 'playbook',
        resource_uri: workflow.resourceUri || undefined,
        tags: parsedTags.length > 0 ? parsedTags : [fallbackTag],
        text: workflow.description,
      };
    });
    zip.file('knowledge.json', JSON.stringify(knowledgeJson, null, 2));

    const knowledgeFolder = zip.folder('knowledge');
    const usedNames = new Set<string>();
    for (const workflow of okfPlaybooks) {
      const baseName = safeFileId(workflow.id || workflow.name).replace(/-/g, '_');
      let cleanName = baseName;
      let suffix = 2;
      while (usedNames.has(cleanName)) cleanName = `${baseName}_${suffix++}`;
      usedNames.add(cleanName);
      const trimmedBody = workflow.description.trim();
      const structuredBody = /^#{2,3}\s+\S/m.test(trimmedBody)
        ? trimmedBody
        : `## Overview\n\n${trimmedBody}`;
      const frontmatter = [
        '---',
        `title: "${workflow.name.replace(/"/g, '\\"')}"`,
        workflow.resourceUri ? `url: "${workflow.resourceUri.replace(/"/g, '\\"')}"` : null,
        workflow.tags ? `tags: "${workflow.tags.replace(/"/g, '\\"')}"` : null,
        `description: "${workflow.description.slice(0, 150).replace(/\n/g, ' ').replace(/"/g, '\\"')}"`,
        '---',
        '',
        `# ${workflow.name}`,
        '',
        structuredBody,
        '',
      ].filter(value => value !== null).join('\n');
      knowledgeFolder?.file(`${cleanName}.md`, frontmatter);
    }
  }

  zip.file('swarm.json', JSON.stringify(swarmJson, null, 2));
  const contentSha256 = await computeArchiveDigest(zip);
  swarmJson.content_sha256 = contentSha256;
  zip.file('swarm.json', JSON.stringify(swarmJson, null, 2));

  return zip;
};

export interface ArchivePreviewFile {
  path: string;
  content: string;
  sizeBytes: number;
}

export interface ArchivePreviewResult {
  files: ArchivePreviewFile[];
  contentSha256: string;
}

export const previewSwarmArchive = async (
  companyInfo: SwarmCompanyInfo,
  agents: Agent[],
  workflows: WorkflowItem[],
  selectedConnectors: string[],
  mcpCatalog: MCPConnector[],
): Promise<ArchivePreviewResult> => {
  const zip = await buildSwarmZip(companyInfo, agents, workflows, selectedConnectors, mcpCatalog);
  const paths = Object.keys(zip.files)
    .filter(name => !zip.files[name].dir)
    .sort((a, b) => {
      if (a === 'swarm.json') return -1;
      if (b === 'swarm.json') return 1;
      return a.localeCompare(b);
    });

  const encoder = new TextEncoder();
  const files: ArchivePreviewFile[] = [];
  let contentSha256 = '';

  for (const path of paths) {
    const content = await zip.file(path)!.async('string');
    if (path === 'swarm.json') {
      try {
        const parsed = JSON.parse(content) as { content_sha256?: string };
        contentSha256 = parsed.content_sha256 || '';
      } catch {
        // Ignore malformed preview JSON
      }
    }
    files.push({
      path,
      content,
      sizeBytes: encoder.encode(content).byteLength,
    });
  }

  return { files, contentSha256 };
};

export const exportSwarmZip = async (
  companyInfo: SwarmCompanyInfo,
  agents: Agent[],
  workflows: WorkflowItem[],
  selectedConnectors: string[],
  mcpCatalog: MCPConnector[],
): Promise<void> => {
  const zip = await buildSwarmZip(companyInfo, agents, workflows, selectedConnectors, mcpCatalog);
  const content = await zip.generateAsync({ type: 'blob' });
  const url = window.URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFileId(companyInfo.name)}-swarm.zip`;
  link.click();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};
