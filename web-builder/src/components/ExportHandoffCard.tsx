import { CheckCircle2, FolderDown, KeyRound, Terminal, X } from 'lucide-react';

export interface ExportHandoffSummary {
  fileName: string;
  agentCount: number;
  workflowCount: number;
  requiredEnvVars: string[];
  hasBundledPythonSkills: boolean;
}

interface ExportHandoffCardProps {
  summary: ExportHandoffSummary;
  onDismiss: () => void;
}

export default function ExportHandoffCard({ summary, onDismiss }: ExportHandoffCardProps) {
  return (
    <section
      aria-label="Next steps in AI-TadPole-OS"
      data-testid="export-handoff-card"
      className="p-5 rounded-2xl bg-cyber-green/5 border border-cyber-green/35 text-left space-y-4 animate-fadeIn"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-cyber-green shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Swarm archive downloaded: <span className="font-mono text-cyber-green">{summary.fileName}</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Includes {summary.agentCount} {summary.agentCount === 1 ? 'agent' : 'agents'} and{' '}
              {summary.workflowCount} {summary.workflowCount === 1 ? 'playbook' : 'playbooks'} with a verified SHA-256 manifest.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss next steps"
          className="focus-sovereign p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-900 cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <ol className="space-y-2 text-xs text-zinc-300">
        <li className="flex items-start gap-2.5">
          <span className="w-5 h-5 rounded-full bg-cyber-green/15 border border-cyber-green/30 text-cyber-green font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
            1
          </span>
          <span>
            Open <strong>AI-TadPole-OS</strong> and navigate to <strong>Template Store</strong>.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-5 h-5 rounded-full bg-cyber-green/15 border border-cyber-green/30 text-cyber-green font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
            2
          </span>
          <span className="flex flex-wrap items-center gap-1">
            Click
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 font-mono text-[11px] text-cyan-300">
              <FolderDown className="w-3 h-3" aria-hidden="true" /> Downloaded Swarms
            </span>
            in the filter bar and select <code className="text-cyber-green font-mono">{summary.fileName}</code>.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span className="w-5 h-5 rounded-full bg-cyber-green/15 border border-cyber-green/30 text-cyber-green font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
            3
          </span>
          <span>
            {summary.requiredEnvVars.length > 0 ? (
              <>
                Complete the <strong>MCP Secrets Wizard</strong> when prompted — enter values locally for{' '}
                <code className="font-mono text-amber-300">{summary.requiredEnvVars.join(', ')}</code>.
              </>
            ) : (
              <>Confirm installation to register your agents and playbooks in your local workspace.</>
            )}
          </span>
        </li>
      </ol>

      {summary.requiredEnvVars.length > 0 && (
        <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 text-[11px] text-zinc-400 flex items-start gap-2">
          <KeyRound className="w-3.5 h-3.5 text-cyber-green shrink-0 mt-0.5" aria-hidden="true" />
          <span>Credentials are never written into the archive; AI-TadPole-OS stores them locally during import.</span>
        </div>
      )}

      {summary.hasBundledPythonSkills && (
        <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/50 text-[11px] text-amber-200 flex items-start gap-2">
          <Terminal className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Bundled Python connector step:</strong> Copy files from <code>skills/*-server.py</code> inside the{' '}
            <code>.zip</code> into your AI-TadPole-OS workspace <code>execution/</code> folder before starting those MCP tools.
          </span>
        </div>
      )}
    </section>
  );
}
