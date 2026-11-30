import { Shield, AlertTriangle, GitBranch, Plug, Workflow } from 'lucide-react';
import type { Agent, MCPConnector, WorkflowItem } from '../types';
import { DANGEROUS_SKILL_SET } from '../constants/capabilities';
import { normalizeMcpGrant } from '../utils/mcpGrants';
import HelpTip from './HelpTip';

interface SwarmTopologyProps {
  agents: Agent[];
  workflows: WorkflowItem[];
  selectedConnectors: string[];
  mcpCatalog: MCPConnector[];
}

function normalizeId(value: string | undefined): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || '';
}

interface TopologyNode {
  agent: Agent;
  cleanId: string;
  effectiveSupervisor: string | null;
  priority: string;
  needsOversight: boolean;
  depth: number;
  hasCycle: boolean;
  hasDanglingSupervisor: boolean;
}

export default function SwarmTopology({
  agents,
  workflows,
  selectedConnectors,
  mcpCatalog,
}: SwarmTopologyProps) {
  if (agents.length === 0) return null;

  const toolRisks = new Map(
    mcpCatalog
      .filter(c => selectedConnectors.includes(c.id))
      .flatMap(c => (c.tools || []).map(t => [t.id, t.risk] as const)),
  );

  // Mirror buildSwarmZip root-resolution logic so the preview matches exported swarm.json
  const normalizedIds = agents.map(a => normalizeId(a.id));
  const idSet = new Set(normalizedIds);
  const explicitNullRootIdx = agents.findIndex(a => a.supervisor === null);
  const criticalUnassignedIdx = agents.findIndex(a => a.supervisor === undefined && a.priority === 'critical');
  const firstUnassignedIdx = agents.findIndex(a => a.supervisor === undefined);
  const rootIdx = explicitNullRootIdx >= 0
    ? explicitNullRootIdx
    : criticalUnassignedIdx >= 0
    ? criticalUnassignedIdx
    : firstUnassignedIdx >= 0
    ? firstUnassignedIdx
    : 0;
  const defaultRootId = normalizedIds[rootIdx];

  const supervisorById = new Map<string, string | null>();
  agents.forEach((agent, index) => {
    const cleanId = normalizedIds[index];
    const hasExplicit = agent.supervisor !== undefined;
    const sup = hasExplicit
      ? (typeof agent.supervisor === 'string' && agent.supervisor.trim() ? normalizeId(agent.supervisor) : null)
      : (cleanId === defaultRootId ? null : defaultRootId);
    supervisorById.set(cleanId, sup);
  });

  const nodes: TopologyNode[] = agents.map((agent, index) => {
    const cleanId = normalizedIds[index];
    const sup = supervisorById.get(cleanId) ?? null;
    const hasDanglingSupervisor = Boolean(sup && !idSet.has(sup));
    let depth = 0;
    let hasCycle = false;

    if (sup && !hasDanglingSupervisor) {
      const visited = new Set<string>([cleanId]);
      let cursor: string | null | undefined = sup;
      while (cursor) {
        if (visited.has(cursor)) {
          hasCycle = true;
          break;
        }
        visited.add(cursor);
        depth += 1;
        cursor = supervisorById.get(cursor);
      }
    }

    const skills = agent.skills || ['read_file'];
    const needsOversight = Boolean(agent.requiresOversight)
      || skills.some(s => DANGEROUS_SKILL_SET.has(s))
      || (agent.mcpTools || []).some(g => ['write', 'execute'].includes(toolRisks.get(normalizeMcpGrant(g)) || ''));

    return {
      agent,
      cleanId,
      effectiveSupervisor: sup,
      priority: agent.priority || (sup === null ? 'critical' : 'normal'),
      needsOversight,
      depth,
      hasCycle,
      hasDanglingSupervisor,
    };
  });

  const isFlatPeerSwarm = nodes.length > 1 && nodes.every(n => n.effectiveSupervisor === null);
  const hasTopologyIssue = nodes.some(n => n.hasCycle || n.hasDanglingSupervisor);
  const maxDepth = Math.max(...nodes.map(n => n.depth), 0);
  const tiers = Array.from({ length: maxDepth + 1 }, (_, d) => nodes.filter(n => n.depth === d));
  const activeConnectors = mcpCatalog.filter(c => selectedConnectors.includes(c.id));
  const agentNameById = new Map(nodes.map(n => [n.cleanId, n.agent.name || n.cleanId]));

  return (
    <section
      aria-label="Live swarm topology"
      data-testid="live-swarm-topology"
      className="p-5 rounded-xl bg-gradient-to-br from-[#12161b] to-[#0a0c10] border border-white/[0.11] shadow-[0_14px_38px_-22px_rgba(34,197,94,0.25)] text-left space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 text-xs font-mono text-zinc-200 uppercase tracking-wider">
          <GitBranch className="w-3.5 h-3.5 text-cyber-green" aria-hidden="true" />
          <span>Live Swarm Topology</span>
          <HelpTip
            label="Live Swarm Topology"
            title="Delegation Graph (swarm.json)"
            description="Shows how AI-TadPole-OS routes work from the Root Coordinator (or autonomous peers) to specialist agents. Edit any agent's Supervisor to reshape tiers."
          />
        </div>
        <span
          className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
            hasTopologyIssue
              ? 'bg-red-950/40 border-red-800/60 text-red-300'
              : isFlatPeerSwarm
              ? 'bg-cyan-950/40 border-cyan-800/60 text-cyan-300'
              : 'bg-cyber-green/10 border-cyber-green/30 text-cyber-green'
          }`}
        >
          {hasTopologyIssue
            ? 'Hierarchy Error'
            : isFlatPeerSwarm
            ? 'Flat Peer Swarm'
            : nodes.length === 1
            ? 'Single Coordinator'
            : `Supervisor DAG (${tiers.length} ${tiers.length === 1 ? 'tier' : 'tiers'})`}
        </span>
      </div>

      <div className="space-y-0">
        {tiers.map((tierNodes, tierIdx) => (
          <div key={tierIdx}>
            {tierIdx > 0 && (
              <div className="relative h-6 flex items-center justify-center" aria-hidden="true">
                <div className="w-px h-full bg-gradient-to-b from-cyber-green/55 to-cyber-green/20" />
                {tierNodes.length > 1 && (
                  <div className="absolute top-1/2 left-1/4 right-1/4 h-px bg-cyber-green/20" />
                )}
                <span className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-cyber-green shadow-[0_0_8px_rgba(34,197,94,0.7)]" />
              </div>
            )}
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                {tierIdx === 0
                  ? (isFlatPeerSwarm ? 'Peer Agents (Autonomous Roots)' : 'Root Coordinator')
                  : `Tier ${tierIdx} Specialists`}
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {tierNodes.map(node => {
                  const supervisorLabel = node.effectiveSupervisor
                    ? (agentNameById.get(node.effectiveSupervisor) || node.effectiveSupervisor)
                    : null;
                  return (
                    <li
                      key={node.agent.id}
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        node.hasCycle || node.hasDanglingSupervisor
                          ? 'bg-red-950/30 border-red-800/60'
                          : tierIdx === 0
                          ? 'bg-gradient-to-br from-cyber-green/[0.10] via-zinc-900/90 to-zinc-950 border-cyber-green/45 shadow-[0_0_24px_-12px_rgba(34,197,94,0.3)]'
                          : 'bg-zinc-900/90 border-white/[0.11]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span aria-hidden="true" className="text-base shrink-0">{node.agent.emoji || '🤖'}</span>
                          <div className="min-w-0">
                            <div className="font-semibold text-zinc-100 truncate">{node.agent.name}</div>
                            <div className="text-[10px] font-mono text-zinc-400 truncate">{node.agent.role || node.cleanId}</div>
                          </div>
                        </div>
                        <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                          node.priority === 'critical'
                            ? 'bg-cyber-green/15 border-cyber-green/35 text-cyber-green'
                            : 'bg-zinc-950 border-zinc-700 text-zinc-300'
                        }`}>
                          {node.priority}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                        {supervisorLabel && (
                          <span className="text-zinc-400">
                            ↳ reports to <span className="text-zinc-200">{supervisorLabel}</span>
                          </span>
                        )}
                        {node.hasCycle && (
                          <span className="text-red-400 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Cycle detected
                          </span>
                        )}
                        {node.hasDanglingSupervisor && (
                          <span className="text-red-400 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Missing supervisor
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/[0.07] text-[10px] font-mono">
                        {node.needsOversight ? (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Shield className="w-3 h-3" aria-hidden="true" /> Oversight
                          </span>
                        ) : (
                          <span className="text-cyber-green">Read-only</span>
                        )}
                        {(node.agent.mcpTools?.length ?? 0) > 0 && (
                          <span className="text-zinc-400">
                            · {node.agent.mcpTools!.length} MCP {node.agent.mcpTools!.length === 1 ? 'grant' : 'grants'}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        ))}
      </div>

      {(activeConnectors.length > 0 || workflows.length > 0) && (
        <div className="pt-3 border-t border-white/[0.08] flex flex-wrap gap-3 text-[11px] font-mono text-zinc-300">
          {workflows.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Workflow className="w-3.5 h-3.5 text-cyber-green shrink-0" aria-hidden="true" />
              <span>{workflows.length} {workflows.length === 1 ? 'playbook' : 'playbooks'} attached</span>
            </div>
          )}
          {activeConnectors.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <Plug className="w-3.5 h-3.5 text-busy shrink-0" aria-hidden="true" />
              <span>MCP endpoints: {activeConnectors.map(c => c.name).join(', ')}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
