import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VALID_RUNTIME_CAPABILITIES } from './_generatedContract.mjs';


const builderRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(builderRoot, '..');
const publicRoot = resolve(builderRoot, 'public');

function parseJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error.message}`, { cause: error });
  }
}

function validateAgentCatalog(path) {
  const catalog = parseJson(path, 'Agent catalog');
  if (!Array.isArray(catalog)) {
    throw new Error('Agent catalog must be a JSON array.');
  }

  const requiredFields = [
    'id',
    'name',
    'description',
    'color',
    'emoji',
    'vibe',
    'prompt',
    'runtimePrompt',
    'department',
    'departmentLabel',
  ];
  const ids = new Set();

  for (const [index, agent] of catalog.entries()) {
    if (!agent || typeof agent !== 'object' || Array.isArray(agent)) {
      throw new Error(`Agent catalog entry ${index} must be an object.`);
    }
    for (const field of requiredFields) {
      if (typeof agent[field] !== 'string' || agent[field].trim() === '') {
        throw new Error(`Agent catalog entry ${index} (${agent.id || 'unknown'}) is missing ${field}.`);
      }
    }
    if (agent.runtimePrompt.length > 800) {
      throw new Error(`Agent catalog entry ${index} (${agent.id}) has runtimePrompt exceeding 800 chars (${agent.runtimePrompt.length}).`);
    }
    if (ids.has(agent.id)) {
      throw new Error(`Agent catalog contains duplicate id: ${agent.id}`);
    }
    ids.add(agent.id);

    if (Array.isArray(agent.skills)) {
      for (const skill of agent.skills) {
        if (!VALID_RUNTIME_CAPABILITIES.has(skill)) {
          throw new Error(`Agent catalog entry ${index} (${agent.id}) has invalid skill: ${skill}`);
        }
      }
    }
  }

  return catalog;
}

function validateMcpRegistry(path) {
  const registry = parseJson(path, 'MCP registry');
  if (!registry || registry.version !== '2.0.0' || !Array.isArray(registry.connectors)) {
    throw new Error('MCP registry must have version "2.0.0" and a connectors array.');
  }
  for (const connector of registry.connectors) {
    if (!connector.id || !connector.name || !connector.path) {
      throw new Error(`Connector missing required fields: ${JSON.stringify(connector)}`);
    }
    if (!Array.isArray(connector.tools) || connector.tools.length === 0) {
      throw new Error(`Connector ${connector.id} must define a non-empty tools manifest.`);
    }
    for (const tool of connector.tools) {
      if (!tool.id || !tool.name || !['read', 'write', 'execute'].includes(tool.risk)) {
        throw new Error(`Tool descriptor invalid in connector ${connector.id}: ${JSON.stringify(tool)}`);
      }
    }
  }
}

mkdirSync(publicRoot, { recursive: true });
mkdirSync(resolve(publicRoot, 'schemas'), { recursive: true });
cpSync(resolve(repositoryRoot, 'registry.json'), resolve(publicRoot, 'registry.json'));
cpSync(resolve(repositoryRoot, 'mcp_registry.json'), resolve(publicRoot, 'mcp_registry.json'));
for (const entry of readdirSync(resolve(repositoryRoot, 'schemas'))) {
  if (entry.endsWith('.json')) {
    cpSync(resolve(repositoryRoot, 'schemas', entry), resolve(publicRoot, 'schemas', entry));
  }
}
cpSync(
  resolve(repositoryRoot, 'mcp-blueprints'),
  resolve(publicRoot, 'mcp-blueprints'),
  { recursive: true, force: true },
);

const registry = parseJson(resolve(publicRoot, 'registry.json'), 'Template registry');
validateMcpRegistry(resolve(publicRoot, 'mcp_registry.json'));
const catalog = validateAgentCatalog(resolve(publicRoot, 'ai-tadpole-catalog.json'));

// Emit per-template local JSON bundles under public/templates-cache/ so the Template Library
// loads instantly and offline without relying on live raw.githubusercontent.com fetches.
const templatesCacheRoot = resolve(publicRoot, 'templates-cache');
rmSync(templatesCacheRoot, { recursive: true, force: true });
mkdirSync(templatesCacheRoot, { recursive: true });

if (registry && Array.isArray(registry.templates)) {
  for (const template of registry.templates) {
    if (template.internal || !template.path) continue;
    const templateDir = resolve(repositoryRoot, template.path);
    const swarmPath = resolve(templateDir, 'swarm.json');
    if (!existsSync(swarmPath)) continue;

    const swarm = parseJson(swarmPath, `Template ${template.id} swarm.json`);
    const agents = {};
    const agentsDir = resolve(templateDir, 'agents');
    if (existsSync(agentsDir)) {
      for (const file of readdirSync(agentsDir)) {
        if (file.endsWith('.json')) {
          agents[`agents/${file}`] = parseJson(resolve(agentsDir, file), `Template ${template.id} ${file}`);
        }
      }
    }

    const workflows = {};
    const workflowsDir = resolve(templateDir, 'workflows');
    if (existsSync(workflowsDir)) {
      for (const file of readdirSync(workflowsDir)) {
        if (file.endsWith('.md')) {
          workflows[`workflows/${file}`] = readFileSync(resolve(workflowsDir, file), 'utf8');
        }
      }
    }

    const mcpsPath = resolve(templateDir, 'mcps.json');
    const mcps = existsSync(mcpsPath) ? parseJson(mcpsPath, `Template ${template.id} mcps.json`) : null;

    const knowledgePath = resolve(templateDir, 'knowledge.json');
    const knowledge = existsSync(knowledgePath) ? parseJson(knowledgePath, `Template ${template.id} knowledge.json`) : null;

    const cacheFile = resolve(templatesCacheRoot, `${template.path}.json`);
    mkdirSync(dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, JSON.stringify({ swarm, agents, workflows, mcps, knowledge }));
  }
}

// Emit a slim runtime catalog stripping unused pre-parsed markdown `sections` (~2.9 MB)
// while keeping the full source catalog intact for repository validation and external tools.
const slimCatalog = catalog.map((agent) => {
  const slim = { ...agent };
  delete slim.sections;
  return slim;
});
writeFileSync(resolve(publicRoot, 'ai-tadpole-catalog.min.json'), JSON.stringify(slimCatalog));
