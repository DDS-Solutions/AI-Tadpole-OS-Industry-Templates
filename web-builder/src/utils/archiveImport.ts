import type JSZip from 'jszip';
import type { Agent, CompanyInfo, MCPConfig, MCPConnector, WorkflowItem } from '../types';
import { normalizeMcpGrant } from './mcpGrants';
import { safeFileId } from './agentHelpers';
import { resolveCanonicalIndustry } from './validation';
import { computeTemplateDigestFromMap } from './archiveDigest';
import {
  hydrateAgentPayload,
  parseKnowledgePlaybooks,
  parseWorkflowFile,
  safeRepoPath,
  type AgentPayload,
  type SwarmPayload,
} from './archiveShared';

const MAX_IMPORT_ARCHIVE_BYTES = 10 * 1024 * 1024; // 10 MB safety ceiling

export interface ImportedSwarmArchive {
  companyInfo: Partial<CompanyInfo>;
  agents: Agent[];
  workflows: WorkflowItem[];
  selectedConnectors: string[];
  importedConnectors: MCPConnector[];
  integrityStatus: 'verified' | 'mismatch' | 'unsigned';
  warnings: string[];
}

export async function importSwarmArchive(
  input: File | ArrayBuffer | Uint8Array,
  mcpCatalog: MCPConnector[] = [],
): Promise<ImportedSwarmArchive> {
  const bytes = input instanceof Uint8Array
    ? input
    : input instanceof ArrayBuffer
    ? new Uint8Array(input)
    : new Uint8Array(await input.arrayBuffer());

  if (bytes.byteLength === 0) {
    throw new Error('The selected archive file is empty.');
  }
  if (bytes.byteLength > MAX_IMPORT_ARCHIVE_BYTES) {
    throw new Error('Archive exceeds the 10 MB safety limit.');
  }

  const warnings: string[] = [];
  const fileNameHint = typeof File !== 'undefined' && input instanceof File ? input.name : 'imported-swarm';

  // Detect ZIP magic header (PK\x03\x04) vs standalone JSON blueprint
  const isZip = bytes.byteLength >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;

  let swarmData: SwarmPayload;
  const agentFiles = new Map<string, AgentPayload>();
  const workflowFiles = new Map<string, string>();
  let mcpConfig: MCPConfig | undefined;
  let knowledgeRaw: unknown;
  let integrityStatus: 'verified' | 'mismatch' | 'unsigned' = 'unsigned';

  if (!isZip) {
    const rawText = new TextDecoder('utf-8').decode(bytes).trim();
    if (!rawText.startsWith('{')) {
      throw new Error('Unsupported file format. Choose an AI-Tadpole-OS .zip/.tadpole archive or swarm.json blueprint.');
    }
    try {
      swarmData = JSON.parse(rawText) as SwarmPayload;
    } catch (err) {
      throw new Error('Blueprint file is not valid JSON.', { cause: err });
    }
    if (!swarmData || typeof swarmData !== 'object' || Array.isArray(swarmData)) {
      throw new Error('swarm.json must contain a JSON object.');
    }
    warnings.push('Imported standalone swarm.json without bundled agents/ or workflows/ files.');
  } else {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(bytes);

    // Normalize paths and reject path traversal entries (zip-slip protection)
    const entryMap = new Map<string, JSZip.JSZipObject>();
    for (const [rawName, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;
      const unsafeOriginalName = (entry as { unsafeOriginalName?: string }).unsafeOriginalName;
      if (typeof unsafeOriginalName === 'string' && unsafeOriginalName.length > 0) {
        safeRepoPath(unsafeOriginalName);
      }
      const safeName = safeRepoPath(rawName);
      entryMap.set(safeName, entry);
    }

    // Detect optional single top-level wrapper folder (e.g. my-swarm/swarm.json)
    let swarmKey = entryMap.has('swarm.json')
      ? 'swarm.json'
      : Array.from(entryMap.keys()).find(k => /(?:^|\/)swarm\.json$/i.test(k));

    if (!swarmKey) {
      throw new Error('Archive is missing swarm.json.');
    }

    const rootPrefix = swarmKey === 'swarm.json' ? '' : swarmKey.slice(0, swarmKey.length - 'swarm.json'.length);
    const normalizedEntries = new Map<string, JSZip.JSZipObject>();
    for (const [key, entry] of entryMap.entries()) {
      const rel = rootPrefix && key.startsWith(rootPrefix) ? key.slice(rootPrefix.length) : key;
      if (rel) normalizedEntries.set(rel, entry);
    }

    swarmKey = 'swarm.json';
    try {
      swarmData = JSON.parse(await normalizedEntries.get(swarmKey)!.async('string')) as SwarmPayload;
    } catch (err) {
      throw new Error('swarm.json inside the archive is not valid JSON.', { cause: err });
    }

    // Verify canonical content_sha256 digest when present
    if (typeof swarmData.content_sha256 === 'string' && swarmData.content_sha256.startsWith('sha256:')) {
      const fileMap: Record<string, Uint8Array> = {};
      for (const [rel, entry] of normalizedEntries.entries()) {
        fileMap[rel] = await entry.async('uint8array');
      }
      const computed = await computeTemplateDigestFromMap(fileMap);
      if (computed === swarmData.content_sha256.toLowerCase()) {
        integrityStatus = 'verified';
      } else {
        integrityStatus = 'mismatch';
        warnings.push('Archive content_sha256 digest does not match its contents (the archive was modified after export). Review all agents and prompts before deploying.');
      }
    }

    for (const [rel, entry] of normalizedEntries.entries()) {
      if (/^agents\/[^/]+\.json$/i.test(rel)) {
        try {
          agentFiles.set(rel, JSON.parse(await entry.async('string')) as AgentPayload);
        } catch {
          warnings.push(`Skipped malformed agent file "${rel}".`);
        }
      } else if (/^workflows\/[^/]+\.md$/i.test(rel)) {
        workflowFiles.set(rel, await entry.async('string'));
      } else if (/^mcps\.json$/i.test(rel)) {
        try {
          mcpConfig = JSON.parse(await entry.async('string')) as MCPConfig;
        } catch {
          warnings.push('Skipped malformed mcps.json.');
        }
      } else if (/^knowledge\.json$/i.test(rel)) {
        try {
          knowledgeRaw = JSON.parse(await entry.async('string'));
        } catch {
          warnings.push('Skipped malformed knowledge.json.');
        }
      }
    }
  }

  // Reconstruct roster preserving supervisor & priority from swarm.json
  const rosterRefs = Array.isArray(swarmData.roster) ? swarmData.roster : [];
  const usedAgentPaths = new Set<string>();
  const agents: Agent[] = [];

  for (const ref of rosterRefs) {
    const refPath = ref.path ? safeRepoPath(ref.path) : `agents/${ref.id}.json`;
    const details = agentFiles.get(refPath) || agentFiles.get(`agents/${ref.id}.json`);
    if (details) {
      usedAgentPaths.add(refPath);
      usedAgentPaths.add(`agents/${ref.id}.json`);
      agents.push(hydrateAgentPayload(details, ref));
    } else {
      warnings.push(`Roster entry "${ref.id}" did not have a matching file at "${refPath}".`);
    }
  }

  // Include any additional agents/*.json not listed in swarm.roster
  for (const [rel, details] of agentFiles.entries()) {
    if (usedAgentPaths.has(rel)) continue;
    const stem = rel.replace(/^agents\//i, '').replace(/\.json$/i, '');
    agents.push(hydrateAgentPayload(details, { id: details.id || stem }));
  }

  // Reconstruct workflows + OKF knowledge playbooks
  const workflows: WorkflowItem[] = [];
  for (const [rel, markdown] of workflowFiles.entries()) {
    workflows.push(parseWorkflowFile(rel, markdown));
  }
  const { playbooks } = parseKnowledgePlaybooks(knowledgeRaw);
  workflows.push(...playbooks);

  // Reconcile MCP servers against catalog or synthesize custom connectors
  const selectedConnectors: string[] = [];
  const importedConnectors: MCPConnector[] = [];
  const rawServers = mcpConfig?.mcpServers || {};
  const serverEntries = Object.entries(rawServers);

  if (serverEntries.length > 0) {
    for (const [serverName, serverCfg] of serverEntries) {
      const matched = mcpCatalog.find(
        c => (c.config?.mcpServers && serverName in c.config.mcpServers)
          || c.id === `mcp-${serverName}`
          || c.id === serverName,
      );
      if (matched) {
        if (!selectedConnectors.includes(matched.id)) {
          selectedConnectors.push(matched.id);
        }
      } else {
        const customId = `imported-${safeFileId(serverName)}`;
        const discoveredTools = new Set<string>();
        for (const agent of agents) {
          for (const grant of agent.mcpTools || []) {
            const norm = normalizeMcpGrant(grant);
            if (norm.startsWith(`${serverName}:`)) {
              discoveredTools.add(norm);
            }
          }
        }
        const tools = discoveredTools.size > 0
          ? Array.from(discoveredTools).map(id => ({
              id,
              name: id.split(':')[1] || id,
              description: `Imported MCP tool (${id})`,
              risk: 'read' as const,
            }))
          : [{
              id: `${serverName}:query`,
              name: 'Query',
              description: `Imported MCP server "${serverName}"`,
              risk: 'read' as const,
            }];

        importedConnectors.push({
          id: customId,
          name: serverName,
          category: 'Imported MCP',
          description: `Imported from archive mcps.json (${serverCfg.url || serverCfg.command || 'custom server'}).`,
          version: '1.0.0',
          path: `mcp-blueprints/${safeFileId(serverName)}`,
          status: 'reviewed',
          isCustom: true,
          tools,
          config: { mcpServers: { [serverName]: serverCfg } },
        });
        selectedConnectors.push(customId);
      }
    }
  } else if (Array.isArray(swarmData.connector_ids)) {
    for (const cid of swarmData.connector_ids) {
      if (mcpCatalog.some(c => c.id === cid)) {
        selectedConnectors.push(cid);
      }
    }
  }

  const rawName = (swarmData.name || fileNameHint.replace(/\.(zip|tadpole|json)$/i, '')).replace(/\s+Swarm$/i, '').trim();
  const canonicalIndustry = swarmData.industry ? (resolveCanonicalIndustry(swarmData.industry) || swarmData.industry.trim()) : '';

  const companyInfo: Partial<CompanyInfo> = {
    name: rawName || 'Imported Swarm',
    mission: swarmData.description || '',
    description: swarmData.description || '',
    industry: canonicalIndustry,
    size: typeof swarmData.company_size === 'number' && swarmData.company_size > 0
      ? String(swarmData.company_size)
      : '25',
    goals: Array.isArray((swarmData as Record<string, unknown>).tags)
      ? ((swarmData as Record<string, unknown>).tags as unknown[]).filter((t): t is string => typeof t === 'string')
      : [],
  };

  return {
    companyInfo,
    agents,
    workflows,
    selectedConnectors,
    importedConnectors,
    integrityStatus,
    warnings,
  };
}
