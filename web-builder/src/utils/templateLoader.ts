import type { MCPConfig, MCPConnector, SwarmDetails, WorkflowItem } from '../types';
import {
  hydrateAgentPayload,
  matchSelectedConnectors,
  parseKnowledgePlaybooks,
  parseWorkflowFile,
  safeRepoPath,
  workflowPathForId,
  type AgentPayload,
  type SwarmPayload,
} from './archiveShared';

const REGISTRY_RAW_BASE = import.meta.env.VITE_RAW_BASE || 'https://raw.githubusercontent.com/DDS-Solutions/AI-Tadpole-OS-Industry-Templates/main';

interface LocalTemplateBundle {
  swarm: SwarmPayload;
  agents?: Record<string, AgentPayload>;
  workflows?: Record<string, string>;
  mcps?: MCPConfig | null;
  knowledge?: unknown[] | null;
}

export const fetchSwarmDetailsFromRepo = async (
  templatePath: string,
  signal?: AbortSignal,
  mcpCatalog: MCPConnector[] = [],
): Promise<SwarmDetails> => {
  const safePath = safeRepoPath(templatePath);

  // Local-first: check bundled static cache under ./templates-cache/ (instant & offline-capable)
  try {
    const localRes = await fetch(`./templates-cache/${safePath}.json`, { signal });
    if (localRes.ok) {
      const bundle = await localRes.json() as LocalTemplateBundle;
      if (bundle && bundle.swarm && typeof bundle.swarm === 'object') {
        const swarmData = bundle.swarm;
        const workflowReferences = new Set<string>(swarmData.global_workflows || []);
        const roster = (swarmData.roster || []).map(reference => {
          const agentKey = safeRepoPath(reference.path);
          const details = bundle.agents?.[agentKey] || bundle.agents?.[`agents/${reference.id}.json`];
          if (!details) throw new Error(`Missing cached agent ${reference.id}`);
          for (const workflowId of details.workflows || []) workflowReferences.add(workflowPathForId(workflowId));
          return hydrateAgentPayload(details, reference);
        });

        const workflows: WorkflowItem[] = [];
        for (const workflowPath of workflowReferences) {
          const safeWorkflowPath = safeRepoPath(workflowPath);
          const markdown = bundle.workflows?.[safeWorkflowPath];
          if (typeof markdown === 'string') {
            workflows.push(parseWorkflowFile(safeWorkflowPath, markdown));
          }
        }

        const mcpConfig = bundle.mcps || undefined;
        const selectedConnectors = matchSelectedConnectors(swarmData, mcpConfig, mcpCatalog);
        const { knowledge, playbooks } = parseKnowledgePlaybooks(bundle.knowledge);
        workflows.push(...playbooks);

        return {
          roster,
          workflows,
          selectedConnectors,
          connectorIds: selectedConnectors,
          mcpConfig,
          knowledge,
        };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    // Fall back to remote raw GitHub fetch if local cache is unavailable
  }

  const rawBase = `${REGISTRY_RAW_BASE}/${safePath}`;
  const response = await fetch(`${rawBase}/swarm.json`, { signal });
  if (!response.ok) throw new Error('Failed to fetch swarm.json');
  const swarmData = await response.json() as SwarmPayload;

  const workflowReferences = new Set<string>(swarmData.global_workflows || []);
  const roster = await Promise.all((swarmData.roster || []).map(async reference => {
    const agentRes = await fetch(`${rawBase}/${safeRepoPath(reference.path)}`, { signal });
    if (!agentRes.ok) throw new Error(`Failed to fetch agent ${reference.id}`);
    const details = await agentRes.json() as AgentPayload;
    for (const workflowId of details.workflows || []) workflowReferences.add(workflowPathForId(workflowId));
    return hydrateAgentPayload(details, reference);
  }));

  const workflows: WorkflowItem[] = await Promise.all(Array.from(workflowReferences).map(async workflowPath => {
    const safeWorkflowPath = safeRepoPath(workflowPath);
    const workflowRes = await fetch(`${rawBase}/${safeWorkflowPath}`, { signal });
    if (!workflowRes.ok) throw new Error(`Failed to fetch workflow ${workflowPath}`);
    const markdown = await workflowRes.text();
    return parseWorkflowFile(safeWorkflowPath, markdown);
  }));

  // Fetch mcps.json if present
  let mcpConfig: MCPConfig | undefined;
  let selectedConnectors: string[] = swarmData.connector_ids || [];
  try {
    const mcpRes = await fetch(`${rawBase}/mcps.json`, { signal });
    if (mcpRes.ok) {
      mcpConfig = await mcpRes.json() as MCPConfig;
      selectedConnectors = matchSelectedConnectors(swarmData, mcpConfig, mcpCatalog);
    }
  } catch {
    // Non-fatal if no mcps.json
  }

  // Fetch knowledge.json if present
  let knowledge: unknown[] = [];
  try {
    const knowledgeRes = await fetch(`${rawBase}/knowledge.json`, { signal });
    if (knowledgeRes.ok) {
      const parsed = await knowledgeRes.json();
      const result = parseKnowledgePlaybooks(parsed);
      knowledge = result.knowledge;
      workflows.push(...result.playbooks);
    }
  } catch {
    // Non-fatal if no knowledge.json
  }

  return {
    roster,
    workflows,
    selectedConnectors,
    connectorIds: selectedConnectors,
    mcpConfig,
    knowledge,
  };
};
