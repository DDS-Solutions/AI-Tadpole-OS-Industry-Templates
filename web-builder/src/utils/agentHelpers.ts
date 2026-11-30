import type { Agent, CatalogAgent } from '../types';
import { DANGEROUS_SKILL_SET } from '../constants/capabilities';
import { DEFAULT_MODEL_SLOTS } from '../constants/_generatedContract';

export const safeFileId = (value: string): string => {
  const normalized = value.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!normalized) throw new Error(`Cannot create a safe file name from "${value}".`);
  return normalized;
};

const NAMED_AGENT_COLORS: Record<string, string> = {
  amber: '#F59E0B',
  blue: '#3B82F6',
  cyan: '#06B6D4',
  gold: '#EAB308',
  green: '#22C55E',
  indigo: '#6366F1',
  'metallic-blue': '#2563EB',
  navy: '#1E40AF',
  'neon-cyan': '#22D3EE',
  'neon-green': '#4ADE80',
  orange: '#F97316',
  pink: '#EC4899',
  purple: '#A855F7',
  red: '#EF4444',
  slate: '#64748B',
  teal: '#14B8A6',
  violet: '#8B5CF6',
  yellow: '#EAB308',
};

export function normalizeAgentColor(rawColor?: string): string {
  const candidate = (rawColor || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(candidate)) {
    return candidate.toUpperCase();
  }
  if (/^#[0-9a-f]{3}$/i.test(candidate)) {
    const [, r, g, b] = candidate;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const mapped = NAMED_AGENT_COLORS[candidate.toLowerCase()];
  return mapped || '#3B82F6';
}

export function catalogAgentToRuntimeAgent(
  catalogAgent: CatalogAgent,
  customOverrides: Partial<Agent> = {},
): Agent {
  const baseId = safeFileId(catalogAgent.id || catalogAgent.name);
  const runtimePrompt = (customOverrides.prompt || catalogAgent.runtimePrompt || catalogAgent.prompt || '').trim();

  if (!runtimePrompt) {
    throw new Error(`Catalog agent "${catalogAgent.name || catalogAgent.id}" has an empty runtime prompt.`);
  }
  if (runtimePrompt.length > 800) {
    throw new Error(`Catalog agent "${catalogAgent.name || catalogAgent.id}" prompt exceeds 800 characters (${runtimePrompt.length}). Shorten the prompt before adding to swarm.`);
  }

  const defaultRole = catalogAgent.role || catalogAgent.vibe || 'Specialist';
  const defaultDepartment = catalogAgent.department || catalogAgent.departmentLabel || 'Operations';
  const defaultDescription = catalogAgent.description || `${catalogAgent.name} - ${defaultRole}`;

  const skills = customOverrides.skills || (catalogAgent.skills && catalogAgent.skills.length > 0 ? [...catalogAgent.skills] : ['read_file', 'grep_search']);
  const hasDangerousSkill = skills.some(s => DANGEROUS_SKILL_SET.has(s));
  const deptCandidate = (customOverrides.department || catalogAgent.department || defaultDepartment).trim().toLowerCase();
  const isPlane2 = deptCandidate === 'plane 2: smb-digital-twin' || deptCandidate === 'plane 2: smb digital twin';

  return {
    id: customOverrides.id || baseId,
    name: customOverrides.name || catalogAgent.name,
    role: customOverrides.role || defaultRole,
    department: customOverrides.department || defaultDepartment,
    description: customOverrides.description || defaultDescription,
    status: 'idle',
    provider: customOverrides.provider || catalogAgent.provider || DEFAULT_MODEL_SLOTS.primary.provider,
    model: customOverrides.model || catalogAgent.model || DEFAULT_MODEL_SLOTS.primary.model_id,
    prompt: runtimePrompt,
    skills,
    workflows: customOverrides.workflows || [],
    mcpTools: customOverrides.mcpTools || [],
    requiresOversight: Boolean(
      isPlane2
        || hasDangerousSkill
        || (customOverrides.requiresOversight !== undefined
          ? customOverrides.requiresOversight
          : catalogAgent.requiresOversight !== undefined
            ? catalogAgent.requiresOversight
            : catalogAgent.requires_oversight !== undefined
              ? catalogAgent.requires_oversight
              : false)
    ),
    emoji: customOverrides.emoji || catalogAgent.emoji || '🤖',
    color: normalizeAgentColor(customOverrides.color || catalogAgent.color),
    vibe: customOverrides.vibe || catalogAgent.vibe || '',
    isCustom: Boolean(customOverrides.isCustom),
    recommendationReason: customOverrides.recommendationReason,
  };
}
