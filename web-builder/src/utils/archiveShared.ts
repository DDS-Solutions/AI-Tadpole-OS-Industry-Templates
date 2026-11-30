import type { Agent, CompanyInfo, MCPConfig, MCPConnector, WorkflowItem } from '../types';
import { safeFileId } from './agentHelpers';
import { inferProvider } from './validation';
import { DEFAULT_MODEL_SLOTS } from '../constants/_generatedContract';

export type SwarmCompanyInfo = Pick<CompanyInfo, 'name' | 'mission' | 'size' | 'industry'> & Partial<CompanyInfo>;

export interface SwarmAgentReference {
  id: string;
  path: string;
  role?: string;
  supervisor?: string | null;
  priority?: 'critical' | 'high' | 'normal' | 'low';
}

export interface AgentPayload {
  id?: string;
  name?: string;
  role?: string;
  department?: string;
  description?: string;
  status?: string;
  model?: string;
  model_id?: string;
  system_prompt?: string;
  skills?: string[];
  workflows?: string[];
  mcp_tools?: string[];
  requires_oversight?: boolean;
  model_config?: {
    provider?: string;
    model_id?: string;
    system_prompt?: string;
  };
  emoji?: string;
  color?: string;
  vibe?: string;
}

export interface SwarmPayload {
  id?: string;
  name?: string;
  description?: string;
  industry?: string;
  company_size?: number;
  maturity?: 'starter' | 'verified';
  content_sha256?: string;
  roster?: SwarmAgentReference[];
  global_workflows?: string[];
  connector_ids?: string[];
  required_mcps?: string;
}

export const safeRepoPath = (value: string): string => {
  const normalized = value.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const parts = normalized.split('/');
  if (!normalized || parts.some(part => !part || part === '.' || part === '..') || /^[a-z]+:/i.test(normalized)) {
    throw new Error(`Unsafe repository path "${value}".`);
  }
  return parts.join('/');
};

export const workflowPathForId = (workflowId: string): string => {
  const fileName = workflowId.endsWith('.md') ? workflowId : `${workflowId}.md`;
  return fileName.includes('/') ? fileName : `workflows/${fileName}`;
};

export function hydrateAgentPayload(details: AgentPayload, reference?: Partial<SwarmAgentReference>): Agent {
  const modelId = details.model_config?.model_id || details.model_id || details.model || DEFAULT_MODEL_SLOTS.primary.model_id;
  let provider = details.model_config?.provider;
  if (!provider) {
    try {
      provider = inferProvider(modelId);
    } catch {
      provider = DEFAULT_MODEL_SLOTS.primary.provider;
    }
  }
  const fallbackId = reference?.id || 'specialist';
  return {
    id: details.id || fallbackId,
    name: details.name || fallbackId,
    role: details.role || reference?.role || '',
    department: details.department || 'Operations',
    description: details.description || `${details.role || reference?.role || 'Specialist'} agent`,
    status: details.status || 'idle',
    provider,
    model: modelId,
    prompt: details.model_config?.system_prompt || details.system_prompt || '',
    skills: Array.isArray(details.skills) ? details.skills : [],
    workflows: Array.isArray(details.workflows) ? details.workflows : [],
    mcpTools: Array.isArray(details.mcp_tools) ? details.mcp_tools : [],
    requiresOversight: Boolean(details.requires_oversight),
    emoji: details.emoji || '🤖',
    color: details.color || '#3B82F6',
    vibe: details.vibe || '',
    ...(reference?.supervisor !== undefined ? { supervisor: reference.supervisor } : {}),
    ...(reference?.priority ? { priority: reference.priority } : {}),
  };
}

export function parseWorkflowFile(safeWorkflowPath: string, markdown: string): WorkflowItem {
  const nameMatch = markdown.match(/^#\s*Workflow:\s*(.*)$/m) || markdown.match(/^#\s*(.*)$/m);
  const fileName = safeWorkflowPath.split('/').pop() || 'workflow.md';
  return {
    id: fileName.replace(/\.md$/i, ''),
    name: nameMatch ? nameMatch[1].trim() : fileName.replace(/\.md$/i, ''),
    description: markdown.replace(/^#.*(?:\r?\n)?/m, '').trim(),
    isOkfPlaybook: false,
  };
}

export function parseKnowledgePlaybooks(parsed: unknown): { knowledge: unknown[]; playbooks: WorkflowItem[] } {
  if (!Array.isArray(parsed)) return { knowledge: [], playbooks: [] };
  const playbooks: WorkflowItem[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.title === 'string' && item.title.trim()) {
      const importedTags = Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map(t => t.trim()).join(', ')
        : typeof item.tags === 'string'
        ? item.tags
        : undefined;
      playbooks.push({
        id: safeFileId(item.title),
        name: item.title,
        description: typeof item.text === 'string' ? item.text : (typeof item.description === 'string' ? item.description : ''),
        isOkfPlaybook: true,
        resourceUri: typeof item.resource_uri === 'string' ? item.resource_uri : undefined,
        topic: typeof item.topic === 'string' ? item.topic : undefined,
        conceptType: typeof item.concept_type === 'string' ? item.concept_type : undefined,
        tags: importedTags || undefined,
      });
    }
  }
  return { knowledge: parsed, playbooks };
}

export function matchSelectedConnectors(
  swarmData: SwarmPayload,
  mcpConfig: MCPConfig | undefined,
  mcpCatalog: MCPConnector[],
): string[] {
  const initial = Array.isArray(swarmData.connector_ids) ? [...swarmData.connector_ids] : [];
  if (initial.length > 0 || !mcpConfig?.mcpServers) return initial;
  return Object.keys(mcpConfig.mcpServers).map(serverName => {
    const matched = mcpCatalog.find(
      c => (c.config?.mcpServers && serverName in c.config.mcpServers)
        || c.id === `mcp-${serverName}`
        || c.id === serverName
        || c.path?.includes(serverName),
    );
    return matched ? matched.id : `mcp-${serverName}`;
  });
}
