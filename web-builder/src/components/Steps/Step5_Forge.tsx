import { AlertCircle, AlertTriangle, Cpu, Shield, Download } from 'lucide-react';
import type { Agent, CompanyInfo, MCPConnector, ValidationIssue, WorkflowItem } from '../../types';
import { scanShieldCapabilities } from '../../utils';
import { buildSwarmDisclosureSummary } from '../../utils/disclosureSummary';
import SwarmTopology from '../SwarmTopology';
import ArchiveInspector from '../ArchiveInspector';
import ExportHandoffCard, { type ExportHandoffSummary } from '../ExportHandoffCard';

interface Step5Props {
  companyInfo: Pick<CompanyInfo, 'name'> & Partial<CompanyInfo>;
  agents: Agent[];
  workflows: WorkflowItem[];
  selectedConnectors?: string[];
  mcpCatalog?: MCPConnector[];
  validationIssues: ValidationIssue[];
  isExporting: boolean;
  lastExportResult?: ExportHandoffSummary | null;
  onDismissExportResult?: () => void;
  onExport: () => void;
  onPrevious: () => void;
  onReset: () => void;
}

export default function Step5_Forge({
  companyInfo,
  agents,
  workflows,
  selectedConnectors = [],
  mcpCatalog = [],
  validationIssues,
  isExporting,
  lastExportResult,
  onDismissExportResult,
  onExport,
  onPrevious,
  onReset
}: Step5Props) {
  const disclosure = buildSwarmDisclosureSummary(agents, selectedConnectors, mcpCatalog);
  const oversightAgents = disclosure.oversightAgents.length;
  const capabilityCount = new Set(agents.flatMap(agent => agent.skills || [])).size;
  const declaredMcpTools = new Set(agents.flatMap(agent => agent.mcpTools || [])).size;
  const errors = validationIssues.filter(issue => issue.severity === 'error');
  const warnings = validationIssues.filter(issue => issue.severity === 'warning');
  const isReady = errors.length === 0;

  return (
    <div
      data-tooltip="Phase 5 Forge Workspace: Inspect the compilation manifest, review prompt capability hints, and generate installation ZIP packages."
      className="w-full sovereign-panel p-5 sm:p-12 text-center animate-fadeIn"
    >
      <div className="bg-cyber-green/20 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-cyber-green/30">
        <Cpu className="text-cyber-green w-8 h-8" />
      </div>

      <div className="max-w-md mx-auto mb-8 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
          <div className="text-[9px] uppercase font-mono text-zinc-600">Capabilities</div>
          <div className="text-lg font-bold text-zinc-200 mt-1">{capabilityCount}</div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
          <div className="text-[9px] uppercase font-mono text-zinc-600">MCP Declarations</div>
          <div className="text-lg font-bold text-zinc-200 mt-1">{declaredMcpTools}</div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
          <div className="text-[9px] uppercase font-mono text-zinc-600">Oversight Agents</div>
          <div className="text-lg font-bold text-zinc-200 mt-1">{oversightAgents}</div>
        </div>
      </div>
      <h2 className="text-2xl font-bold mb-1">Phase 5: Validate & Export</h2>
      <p className="text-xs font-mono text-zinc-500 mb-6">Forge diagnostics & AI-Tadpole-OS package compilation</p>
      <p className="text-zinc-400 max-w-md mx-auto mb-8 text-sm leading-relaxed">
        Your swarm configuration for <span className="text-white font-bold">{companyInfo.name}</span> is ready for validation.
        The package includes {agents.length} {agents.length === 1 ? 'agent' : 'agents'} and {workflows.length} {workflows.length === 1 ? 'workflow' : 'workflows'}.
      </p>

      <div
        role={isReady ? 'status' : 'alert'}
        className={`max-w-md mx-auto mb-8 rounded-xl border p-4 text-left ${
          !isReady
            ? 'border-red-900/60 bg-red-950/30 text-red-200'
            : warnings.length > 0
              ? 'border-amber-900/60 bg-amber-950/20 text-amber-200'
              : 'border-cyber-green/30 bg-cyber-green/10 text-cyber-green'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {!isReady ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          ) : warnings.length > 0 ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          ) : (
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-cyber-green" />
          )}
          <div>
            <div className="text-xs font-bold text-white">
              {!isReady
                ? `${errors.length} blocking validation ${errors.length === 1 ? 'error' : 'errors'}`
                : warnings.length > 0
                  ? `${warnings.length} non-blocking ${warnings.length === 1 ? 'warning' : 'warnings'}`
                  : 'Contract validation passed'}
            </div>
            {!isReady ? (
              <div className="mt-2 space-y-1.5 text-[11px] text-zinc-300">
                {errors.map(err => (
                  <div key={err.id} className="p-2 rounded bg-red-950/40 border border-red-900/50 text-left">
                    <p className="font-semibold text-red-200">{err.message}</p>
                    {err.suggestedAction && <p className="text-zinc-400 text-[10px] mt-0.5">{err.suggestedAction}</p>}
                  </div>
                ))}
              </div>
            ) : warnings.length > 0 ? (
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                {warnings[0].message}
              </p>
            ) : (
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                The blueprint is structurally ready for archive generation.
              </p>
            )}
          </div>
        </div>
      </div>

      <div data-tooltip="Archive Manifest: List of configuration maps, agent prompt profiles, and SOP documents structured in the build." className="max-w-sm mx-auto p-4 bg-zinc-950 border border-zinc-800 rounded-xl text-left font-mono text-xs text-zinc-500 mb-6">
        <div className="mb-2">Manifest:</div>
        {(() => {
          const standardWorkflowCount = workflows.filter(w => !w.isOkfPlaybook).length;
          const okfPlaybookCount = workflows.filter(w => w.isOkfPlaybook).length;
          return (
            <ul className="space-y-1">
              <li className="flex items-center gap-2"><div className="w-1 h-1 bg-cyber-green rounded-full" /> swarm.json</li>
              <li className="flex items-center gap-2"><div className="w-1 h-1 bg-cyber-green rounded-full" /> agents/ ({agents.length} {agents.length === 1 ? 'file' : 'files'})</li>
              <li className="flex items-center gap-2"><div className="w-1 h-1 bg-cyber-green rounded-full" /> workflows/ ({standardWorkflowCount} {standardWorkflowCount === 1 ? 'file' : 'files'})</li>
              {okfPlaybookCount > 0 && (
                <li className="flex items-center gap-2"><div className="w-1 h-1 bg-cyber-green rounded-full" /> knowledge/ ({okfPlaybookCount} {okfPlaybookCount === 1 ? 'playbook' : 'playbooks'} + knowledge.json)</li>
              )}
            </ul>
          );
        })()}
      </div>

      <div data-testid="swarm-disclosure-card" className="max-w-md mx-auto p-4 bg-zinc-950 border border-zinc-800 rounded-xl text-left font-mono text-[11px] text-zinc-400 mb-8 space-y-2">
        <div className="text-zinc-200 font-bold uppercase tracking-wider text-[10px]">What This Swarm Can Do</div>
        <div><span className="text-zinc-500">Capabilities:</span> {disclosure.capabilities.join(', ') || 'none'}</div>
        <div><span className="text-zinc-500">MCP Grants:</span> {disclosure.mcpGrants.join(', ') || 'none'}</div>
        {disclosure.requiredEnvVars.length > 0 && (
          <div><span className="text-zinc-500">Env Vars:</span> {disclosure.requiredEnvVars.join(', ')}</div>
        )}
        {disclosure.egressUrls.length > 0 && (
          <div className="text-amber-300"><span className="text-zinc-500">Egress:</span> {disclosure.egressUrls.join(', ')}</div>
        )}
        {disclosure.hasBundledPythonSkills && (
          <div className="p-2.5 rounded bg-amber-950/30 border border-amber-800/50 text-amber-200 font-sans">
            Note: Local <code>.zip</code> import on AI-TadPole-OS v1.1.464 skips <code>skills/</code>; copy bundled <code>skills/*-server.py</code> into <code>execution/</code> manually (Template Store installs handle this automatically).
          </div>
        )}
      </div>

      <div className="max-w-2xl mx-auto mb-8 space-y-6">
        <SwarmTopology
          agents={agents}
          workflows={workflows}
          selectedConnectors={selectedConnectors}
          mcpCatalog={mcpCatalog}
        />
        <ArchiveInspector
          companyInfo={{
            name: companyInfo.name,
            mission: companyInfo.mission || '',
            size: companyInfo.size || '25',
            industry: companyInfo.industry || '',
          }}
          agents={agents}
          workflows={workflows}
          selectedConnectors={selectedConnectors}
          mcpCatalog={mcpCatalog}
          disabled={!isReady}
        />
      </div>

      {/* Advisory prompt review. Enforcement happens in repository and consumer gates. */}
      {(() => {
        const allWarnings: { agentName: string; emoji: string; capability: string; reason: string; severity: 'red' | 'amber' }[] = [];
        agents.forEach(agent => {
          const warnings = scanShieldCapabilities(agent.prompt || '');
          warnings.forEach(w => {
            allWarnings.push({
              agentName: agent.name,
              emoji: agent.emoji || '🤖',
              ...w
            });
          });
        });

        const isClear = allWarnings.length === 0;

        return (
          <div className="max-w-md mx-auto mb-12 bg-zinc-950/80 border rounded-xl overflow-hidden text-left sovereign-transition font-mono text-xs" style={{ borderColor: isClear ? '#10B981' : '#F59E0B' }}>
            <div className={`p-4 flex items-center gap-3 border-b ${isClear ? 'bg-emerald-950/20 border-emerald-900/40' : 'bg-amber-950/20 border-amber-900/40'}`} style={{ borderColor: isClear ? 'color-mix(in srgb, #10B981 30%, transparent)' : 'color-mix(in srgb, #F59E0B 30%, transparent)' }}>
              <Shield className={`w-5 h-5 ${isClear ? 'text-emerald-500' : 'text-amber-500'}`} />
              <div>
                <h4 className="font-bold text-xs text-white uppercase tracking-wider cursor-help" data-tooltip="Keyword-based advisory review of prompt text; repository and AI-Tadpole-OS checks remain required.">Prompt Capability Advisory</h4>
                <p className="text-[10px] text-zinc-400 font-mono mt-0.5 font-normal">
                  {isClear ? 'No capability keywords detected' : 'Manual security review recommended'}
                </p>
              </div>
            </div>
            <div className="p-4 space-y-3 font-mono text-xs leading-normal">
              {isClear ? (
                <div className="text-zinc-400 leading-relaxed text-[11px]">
                  🟢 No configured capability keywords were found. This is an advisory result, not proof that the archive is safe or permission-free. Repository validation and AI-Tadpole-OS runtime controls still apply.
                </div>
              ) : (
                <>
                  <div className="text-zinc-400 mb-2 leading-relaxed text-[11px]">
                    ⚠️ The following prompts contain capability-related keywords. Review the archive and configure explicit AI-Tadpole-OS permissions before use; this advisory does not itself trigger or guarantee an authorization prompt.
                  </div>
                  <div className="space-y-2 max-h-[160px] overflow-y-auto custom-scrollbar pr-1">
                    {allWarnings.map((w, idx) => (
                      <div key={idx} className="p-2.5 rounded bg-zinc-900/80 border border-zinc-850/80 flex flex-col gap-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-[10px] text-zinc-200 flex items-center gap-1.5">
                            <span className="select-none">{w.emoji}</span> {w.agentName}
                          </span>
                          <span className={`text-[8px] px-1.5 py-0.25 rounded border uppercase tracking-tighter ${w.severity === 'red' ? 'text-rose-500 bg-rose-500/5 border-rose-500/20' : 'text-amber-500 bg-amber-500/5 border-amber-500/20'}`}>
                            {w.capability}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-500 leading-normal">{w.reason}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

      <div className="flex flex-col gap-4 items-center mt-8">
        <button
          type="button"
          onClick={onExport}
          disabled={!isReady || isExporting}
          data-tooltip="Generate deterministic AI-Tadpole-OS .zip package with swarm.json, agent prompts, and playbooks"
          className="focus-sovereign bg-cyber-green text-zinc-950 font-black px-12 py-4 rounded-xl motion-safe:hover:scale-105 transition-all flex items-center gap-3 cursor-pointer shadow-[0_0_20px_rgba(34,197,94,0.3)] text-sm uppercase font-mono tracking-wider disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
        >
          <Download className="w-6 h-6" /> {isExporting ? 'Packaging Swarm...' : 'Export Swarm Archive'}
        </button>

        {lastExportResult && (
          <div className="w-full max-w-2xl mt-2">
            <ExportHandoffCard
              summary={lastExportResult}
              onDismiss={() => onDismissExportResult?.()}
            />
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3 sm:gap-8 items-center mt-4">
          <button
            type="button"
            onClick={onPrevious}
            className="focus-sovereign rounded px-2 py-1 text-zinc-400 hover:text-white transition-colors text-xs font-mono tracking-wider uppercase cursor-pointer"
          >
            &larr; Previous Step
          </button>
          <button
            type="button"
            onClick={onReset}
            data-tooltip="Discard current workspace edits and start a fresh configuration"
            className="tooltip-top-end focus-sovereign rounded px-2 py-1 text-zinc-400 hover:text-white transition-colors text-xs font-mono tracking-wider uppercase cursor-pointer"
          >
            Restart Configuration
          </button>
        </div>
      </div>
    </div>
  );
}
