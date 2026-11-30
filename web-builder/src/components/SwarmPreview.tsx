import { useState } from 'react';
import { GitBranch, Plug, Shield, Workflow } from 'lucide-react';

interface PreviewSpecialist {
  emoji: string;
  name: string;
  role: string;
  oversight: boolean;
  mcpCount?: number;
}

interface PreviewSwarm {
  id: string;
  label: string;
  coordinator: {
    emoji: string;
    name: string;
    role: string;
    oversight: boolean;
  };
  specialists: PreviewSpecialist[];
  playbooks: number;
  mcpSummary: string;
}

const PREVIEW_SWARMS: PreviewSwarm[] = [
  {
    id: 'field-services',
    label: 'Field Services',
    coordinator: {
      emoji: '🧭',
      name: 'Dispatch Coordinator',
      role: 'Schedule & Escalation Lead',
      oversight: true,
    },
    specialists: [
      { emoji: '📋', name: 'Estimate Drafter', role: 'Quotes & Scope Prep', oversight: true, mcpCount: 2 },
      { emoji: '💬', name: 'Customer Follow-Up', role: 'Status & Reminders', oversight: false, mcpCount: 1 },
    ],
    playbooks: 3,
    mcpSummary: 'CRM & Calendar MCP',
  },
  {
    id: 'legal',
    label: 'Legal',
    coordinator: {
      emoji: '⚖️',
      name: 'Legal Client Intake',
      role: 'Matter & Conflict Coordinator',
      oversight: true,
    },
    specialists: [
      { emoji: '📑', name: 'Contract Reviewer', role: 'Redline & Playbook Check', oversight: true },
      { emoji: '🛡️', name: 'Compliance Checker', role: 'Docket & Deadlines', oversight: true },
    ],
    playbooks: 3,
    mcpSummary: 'Document Vault (Read-only)',
  },
  {
    id: 'saas-ops',
    label: 'SaaS Ops',
    coordinator: {
      emoji: '🚀',
      name: 'Incident Commander',
      role: 'Triage & Release Coordinator',
      oversight: true,
    },
    specialists: [
      { emoji: '🔍', name: 'Log Analyst', role: 'Root-Cause Diagnostics', oversight: false, mcpCount: 2 },
      { emoji: '🔧', name: 'Remediation Drafter', role: 'PR & Runbook Prep', oversight: true, mcpCount: 1 },
    ],
    playbooks: 4,
    mcpSummary: 'GitHub & Telemetry MCP',
  },
];

// Interactive preview mirroring the exact Supervisor DAG grammar used inside the workspace.
export default function SwarmPreview() {
  const [activeId, setActiveId] = useState<string>(PREVIEW_SWARMS[0].id);
  const swarm = PREVIEW_SWARMS.find(item => item.id === activeId) ?? PREVIEW_SWARMS[0];

  return (
    <div
      className="swarm-preview"
      aria-label="Interactive example swarm blueprint topology"
    >
      {/* Top Header & Domain Presets */}
      <div className="px-5 pt-4 pb-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-200 uppercase tracking-wider">
          <GitBranch className="w-3.5 h-3.5 text-cyber-green shrink-0" aria-hidden="true" />
          <span>Blueprint Topology</span>
        </div>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-950/90 border border-white/[0.08]" role="group" aria-label="Example industry blueprints">
          {PREVIEW_SWARMS.map(item => {
            const isActive = item.id === swarm.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveId(item.id)}
                className={`focus-sovereign px-2.5 py-1 rounded-md text-[10px] font-mono transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-cyber-green/15 text-cyber-green border border-cyber-green/35 font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Supervisor DAG Stage (Unified with Workspace SwarmTopology) */}
      <div className="p-5 space-y-0">
        {/* Tier 0: Root Coordinator */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            Root Coordinator
          </span>
          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-cyber-green/10 border border-cyber-green/30 text-cyber-green">
            Supervisor DAG (2 tiers)
          </span>
        </div>

        <div className="p-3.5 rounded-xl border border-cyber-green/45 bg-gradient-to-br from-cyber-green/[0.11] via-zinc-900/90 to-zinc-950 shadow-[0_0_28px_-12px_rgba(34,197,94,0.35)] space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span aria-hidden="true" className="text-lg shrink-0">{swarm.coordinator.emoji}</span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-50 truncate">{swarm.coordinator.name}</div>
                <div className="text-[11px] font-mono text-zinc-300/90 truncate">{swarm.coordinator.role}</div>
              </div>
            </div>
            <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-cyber-green/15 border border-cyber-green/35 text-cyber-green shrink-0">
              critical
            </span>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-white/[0.08] text-[10px] font-mono">
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Shield className="w-3 h-3" aria-hidden="true" /> Human Oversight
            </span>
            <span className="text-zinc-400">· Routes tasks &amp; approvals</span>
          </div>
        </div>

        {/* Visual DAG Connector Rail */}
        <div className="relative h-7 flex items-center justify-center" aria-hidden="true">
          <div className="w-px h-full bg-gradient-to-b from-cyber-green/60 to-cyber-green/25" />
          <div className="absolute top-1/2 left-1/4 right-1/4 h-px bg-cyber-green/25" />
          <span className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-cyber-green shadow-[0_0_10px_rgba(34,197,94,0.75)]" />
        </div>

        {/* Tier 1: Specialists */}
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-2">
          Tier 1 Specialists
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {swarm.specialists.map(spec => (
            <li
              key={spec.name}
              className="p-3 rounded-xl border border-white/[0.11] bg-zinc-900/90 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span aria-hidden="true" className="text-base shrink-0">{spec.emoji}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">{spec.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400 truncate">{spec.role}</div>
                  </div>
                </div>
                <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-zinc-300 shrink-0">
                  normal
                </span>
              </div>
              <div className="text-[10px] font-mono text-zinc-400 truncate">
                ↳ reports to <span className="text-zinc-200">{swarm.coordinator.name}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-white/[0.07] text-[10px] font-mono">
                {spec.oversight ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Shield className="w-3 h-3" aria-hidden="true" /> Oversight
                  </span>
                ) : (
                  <span className="text-cyber-green">Read-only</span>
                )}
                {spec.mcpCount && (
                  <span className="text-zinc-400">
                    · {spec.mcpCount} MCP {spec.mcpCount === 1 ? 'grant' : 'grants'}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Footer matching Workspace Topology metadata bar */}
      <div className="px-5 py-3 border-t border-white/[0.08] bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Workflow className="w-3.5 h-3.5 text-cyber-green shrink-0" aria-hidden="true" />
            {swarm.playbooks} playbooks
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Plug className="w-3.5 h-3.5 text-busy shrink-0" aria-hidden="true" />
            {swarm.mcpSummary}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[10px] text-cyber-green">
          <span className="status-dot" /> SHA-256 blueprint
        </span>
      </div>
    </div>
  );
}
