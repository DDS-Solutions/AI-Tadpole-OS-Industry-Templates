import { useState } from 'react';
import { FileCode2, Copy, Check, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import type { Agent, MCPConnector, WorkflowItem } from '../types';
import type { ArchivePreviewResult } from '../utils/archiveExport';
import type { SwarmCompanyInfo } from '../utils/archiveShared';
import HelpTip from './HelpTip';

interface ArchiveInspectorProps {
  companyInfo: SwarmCompanyInfo;
  agents: Agent[];
  workflows: WorkflowItem[];
  selectedConnectors: string[];
  mcpCatalog: MCPConnector[];
  disabled?: boolean;
}

export default function ArchiveInspector({
  companyInfo,
  agents,
  workflows,
  selectedConnectors,
  mcpCatalog,
  disabled = false,
}: ArchiveInspectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [preview, setPreview] = useState<ArchivePreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedPath, setSelectedPath] = useState<string>('swarm.json');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const loadPreview = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { previewSwarmArchive } = await import('../utils/archiveExport');
      const result = await previewSwarmArchive(companyInfo, agents, workflows, selectedConnectors, mcpCatalog);
      setPreview(result);
      if (result.files.length > 0 && !result.files.some(f => f.path === selectedPath)) {
        setSelectedPath(result.files[0].path);
      }
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      void loadPreview();
    }
  };

  const activeFile = preview?.files.find(f => f.path === selectedPath) || preview?.files[0] || null;

  const handleCopy = async () => {
    if (!activeFile || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      setTimeout(() => setCopiedPath(curr => (curr === activeFile.path ? null : curr)), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div
      data-testid="archive-file-inspector"
      className="rounded-xl bg-zinc-950 border border-zinc-800/80 text-left overflow-hidden"
    >
      <button
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        aria-expanded={isOpen}
        className="focus-sovereign w-full px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono text-zinc-300 hover:bg-zinc-900/60 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className="flex items-center gap-2">
          <FileCode2 className="w-4 h-4 text-cyber-green shrink-0" aria-hidden="true" />
          <span className="uppercase font-semibold">Inspect Generated Archive Files</span>
        </span>
        <span className="flex items-center gap-2 text-[10px] text-zinc-400">
          {disabled ? 'Resolve errors to preview' : isOpen ? 'Hide' : 'Preview JSON & Markdown'}
          {isOpen ? <ChevronUp className="w-4 h-4" aria-hidden="true" /> : <ChevronDown className="w-4 h-4" aria-hidden="true" />}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-zinc-800/80 p-4 space-y-3">
          {isLoading ? (
            <p className="text-xs font-mono text-zinc-400 py-4 text-center">Building archive preview...</p>
          ) : error ? (
            <div role="alert" className="p-3 rounded-lg bg-red-950/40 border border-red-900/60 text-red-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : preview && activeFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
                <span className="inline-flex items-center gap-1 flex-wrap">
                  <span>
                    {preview.files.length} files · canonical digest:{' '}
                    <code className="text-cyber-green">{preview.contentSha256.slice(0, 23)}…</code>
                  </span>
                  <HelpTip
                    label="canonical SHA-256 digest"
                    title="Tamper-Evident Archive Digest"
                    description="Computed over every file in the ZIP (excluding the digest field itself). Swarm Architect and AI-TadPole-OS verify this hash on import to catch post-export edits."
                  />
                </span>
                <button
                  type="button"
                  onClick={() => { void loadPreview(); }}
                  className="focus-sovereign px-2 py-1 rounded border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 cursor-pointer"
                >
                  Refresh preview
                </button>
              </div>

              <div className="flex flex-col md:flex-row gap-3 min-h-[240px]">
                <nav
                  aria-label="Archive files"
                  className="w-full md:w-56 shrink-0 max-h-64 overflow-y-auto custom-scrollbar flex md:flex-col gap-1 border border-zinc-800/80 rounded-lg p-1.5 bg-zinc-900/40"
                >
                  {preview.files.map(file => {
                    const isSelected = file.path === activeFile.path;
                    return (
                      <button
                        type="button"
                        key={file.path}
                        onClick={() => setSelectedPath(file.path)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`focus-sovereign shrink-0 md:w-full text-left px-2.5 py-1.5 rounded text-[11px] font-mono flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-zinc-800 text-cyber-green font-semibold'
                            : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                        }`}
                      >
                        <span className="truncate">{file.path}</span>
                        <span className="text-[9px] text-zinc-500 shrink-0">{file.sizeBytes}B</span>
                      </button>
                    );
                  })}
                </nav>

                <div className="flex-1 min-w-0 border border-zinc-800/80 rounded-lg bg-zinc-900/30 flex flex-col overflow-hidden">
                  <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-300">
                    <span className="truncate">{activeFile.path}</span>
                    <button
                      type="button"
                      onClick={() => { void handleCopy(); }}
                      className="focus-sovereign inline-flex items-center gap-1 px-2 py-1 rounded border border-zinc-800 bg-zinc-950 hover:bg-zinc-800 text-[10px] text-zinc-300 cursor-pointer"
                    >
                      {copiedPath === activeFile.path ? (
                        <>
                          <Check className="w-3 h-3 text-cyber-green" aria-hidden="true" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 text-[11px] font-mono text-zinc-300 leading-relaxed overflow-auto max-h-64 custom-scrollbar whitespace-pre">
                    <code>{activeFile.content}</code>
                  </pre>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
