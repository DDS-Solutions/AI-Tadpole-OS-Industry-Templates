import type { MCPConfig, MCPToolDescriptor } from '../types';
import type { AgentPayload, SwarmPayload } from './archiveShared';
import { isValidMcpGrant, normalizeMcpGrant } from './mcpGrants';

function object(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be a list.`);
  return value;
}

function strings(data: Record<string, unknown>, path: string, keys: string[]) {
  for (const key of keys) {
    if (data[key] !== undefined && typeof data[key] !== 'string') {
      throw new Error(`${path}.${key} must be text.`);
    }
  }
}

function stringLists(data: Record<string, unknown>, path: string, keys: string[]) {
  for (const key of keys) {
    if (data[key] !== undefined && array(data[key], `${path}.${key}`).some(v => typeof v !== 'string')) {
      throw new Error(`${path}.${key} must contain only text.`);
    }
  }
}

// Validate the fields the builder consumes before hydrating any application state.
export function parseSwarm(value: unknown): SwarmPayload {
  const data = object(value, 'swarm.json');
  strings(data, 'swarm.json', ['name', 'industry', 'description', 'content_sha256', 'id', 'required_mcps']);
  stringLists(data, 'swarm.json', ['tags', 'connector_ids', 'global_workflows']);
  if (data.company_size !== undefined && !Number.isSafeInteger(data.company_size)) {
    throw new Error('swarm.json.company_size must be an integer.');
  }
  if (data.roster !== undefined) {
    array(data.roster, 'swarm.json.roster').forEach((entry, i) => {
      const path = `swarm.json.roster[${i}]`;
      const ref = object(entry, path);
      strings(ref, path, ['id', 'path', 'role', 'priority']);
      if (!ref.id) throw new Error(`${path}.id is required.`);
      if (ref.supervisor !== null) strings(ref, path, ['supervisor']);
      if (ref.priority !== undefined && !['critical', 'high', 'normal', 'low'].includes(String(ref.priority))) {
        throw new Error(`${path}.priority is invalid.`);
      }
    });
  }
  return data as SwarmPayload;
}

export function parseAgent(value: unknown, path: string): AgentPayload {
  const data = object(value, path);
  strings(data, path, ['id', 'name', 'role', 'department', 'description', 'status', 'model',
    'model_id', 'system_prompt', 'color', 'emoji', 'vibe']);
  stringLists(data, path, ['skills', 'workflows', 'mcp_tools']);
  if (data.requires_oversight !== undefined && typeof data.requires_oversight !== 'boolean') {
    throw new Error(`${path}.requires_oversight must be a boolean.`);
  }
  for (const key of ['model_config', 'model_config2', 'model_config3']) {
    if (data[key] === undefined) continue;
    const configPath = `${path}.${key}`;
    const slot = object(data[key], configPath);
    strings(slot, configPath, ['provider', 'model_id', 'modelId', 'system_prompt', 'systemPrompt']);
    for (const [field, alias] of [['model_id', 'modelId'], ['system_prompt', 'systemPrompt'], ['max_turns', 'maxTurns']]) {
      if (slot[alias] === undefined) continue;
      if (slot[field] !== undefined && slot[field] !== slot[alias]) {
        throw new Error(`${configPath} has conflicting ${field} and ${alias}.`);
      }
      slot[field] = slot[alias];
    }
  }
  return data as AgentPayload;
}

export function parseMcpConfig(value: unknown): MCPConfig {
  const data = object(value, 'mcps.json');
  const servers = object(data.mcpServers, 'mcps.json.mcpServers');
  for (const [key, server] of Object.entries(servers)) {
    const path = `mcps.json.mcpServers.${key}`;
    const config = object(server, path);
    strings(config, path, ['command', 'url', 'protocol_version']);
    stringLists(config, path, ['args']);
    for (const field of ['headers', 'env']) {
      if (config[field] === undefined) continue;
      const values = object(config[field], `${path}.${field}`);
      strings(values, `${path}.${field}`, Object.keys(values));
    }
  }
  return { mcpServers: servers as MCPConfig['mcpServers'] };
}

export function parseLockedTools(value: unknown): Map<string, MCPToolDescriptor> {
  const path = 'connector-lock.json';
  const tools = new Map<string, MCPToolDescriptor>();
  const lock = object(value, path);
  for (const entry of array(lock.connectors, path + '.connectors')) {
    const connector = object(entry, path);
    if (connector.tools === undefined) continue; // Older locks only recorded provenance.
    for (const item of array(connector.tools, path + '.tools')) {
      const { id, name, risk } = object(item, path);
      if (typeof id !== 'string' || !isValidMcpGrant(id) || typeof name !== 'string'
        || (risk !== 'read' && risk !== 'write' && risk !== 'execute' && risk !== 'unknown')) {
        throw new Error('Invalid tool declaration in connector-lock.json.');
      }
      const grant = normalizeMcpGrant(id);
      if (tools.has(grant)) throw new Error(`Duplicate tool "${grant}" in connector-lock.json.`);
      tools.set(grant, { id: grant, name, risk, description: `Imported MCP tool (${grant})` });
    }
  }
  return tools;
}
