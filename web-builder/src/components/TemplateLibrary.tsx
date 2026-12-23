import { AlertCircle, Cpu, Download, Search } from 'lucide-react';
import type { Agent, SwarmDetails, TemplateItem } from '../types';

interface TemplateLibraryProps {
  totalTemplateCount: number;
  filteredTemplates: TemplateItem[];
  searchTerm: string;
  onSearchChange: (value: string) => void;
  selectedTemplateId: string | null;
  selectedTemplate: TemplateItem | null;
  isLoadingSwarmDetails: boolean;
  loadedSwarmDetails: SwarmDetails | null;
  swarmLoadError: string | null;
  onSelectTemplate: (template: TemplateItem) => void;
  onUpdateSelectedTemplate: <K extends keyof TemplateItem>(key: K, value: TemplateItem[K]) => void;
  onRetryFetch: (templatePath: string) => void;
  onLoadTemplate: (jumpToReview: boolean) => void;
  onClose: () => void;
}

export default function TemplateLibrary({
  totalTemplateCount,
  filteredTemplates,
  searchTerm,
  onSearchChange,
  selectedTemplateId,
  selectedTemplate,
  isLoadingSwarmDetails,
  loadedSwarmDetails,
  swarmLoadError,
  onSelectTemplate,
  onUpdateSelectedTemplate,
  onRetryFetch,
  onLoadTemplate,
  onClose,
}: TemplateLibraryProps) {
  const canLoad = !isLoadingSwarmDetails
    && Boolean(selectedTemplate?.name.trim())
    && Boolean(loadedSwarmDetails?.roster && loadedSwarmDetails.roster.length > 0)
    && !swarmLoadError;

  return (
    <section className="w-full my-6 animate-fadeIn" aria-label="Industry template library">
      <div className="template-library sovereign-panel p-6 flex flex-col min-h-[600px] border-zinc-800/80 bg-zinc-950">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-6 border-b border-zinc-800 gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-cyber-green" /> Pre-built Industry Templates
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 text-xs font-mono">
                {totalTemplateCount} templates
              </span>
            </div>
            <p className="text-zinc-400 text-xs mt-1">Explore, edit, and select pre-configured agent swarms in the ecosystem</p>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <search className="relative w-full md:w-72">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                className="w-full bg-zinc-900 border border-zinc-800 rounded-full py-2 pl-10 pr-4 text-xs focus:border-cyber-green outline-none text-zinc-300"
                placeholder="Search industries, teams, or tasks..."
                aria-label="Search industry templates"
                type="search"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={searchTerm}
                onChange={e => onSearchChange(e.target.value)}
              />
            </search>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-400 hover:text-white text-xs font-mono cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-[480px]">
          <div className="w-full lg:w-2/5 pr-0 lg:pr-6 max-h-[500px] overflow-y-auto custom-scrollbar flex flex-col gap-2 border-r border-zinc-850">
            {filteredTemplates.length === 0 ? (
              <div className="text-zinc-500 text-xs font-mono p-4 text-center">No templates match search criteria</div>
            ) : (
              filteredTemplates.map(template => {
                const isSelected = selectedTemplateId === template.id;
                return (
                  <button
                    type="button"
                    key={template.id}
                    onClick={() => onSelectTemplate(template)}
                    aria-pressed={isSelected}
                    className={`focus-sovereign w-full p-4 rounded-xl border sovereign-transition cursor-pointer text-left ${
                      isSelected
                        ? 'bg-zinc-900 border-cyber-green/50 text-white'
                        : 'bg-zinc-950/40 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <span className="flex justify-between items-start mb-1.5 gap-2">
                      <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">{template.industry}</span>
                      <span className="flex items-center gap-1.5">
                        {template.maturity && (
                          <span
                            data-tooltip={
                              template.maturity === 'verified'
                                ? 'Verified Cohort: Includes full I/O contract schemas, multi-slot orchestration, oversight policies, and eval suite'
                                : 'Starter Template: Pre-built industry scaffold ready for customization and validation'
                            }
                            className={`tooltip-left text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border cursor-help ${
                              template.maturity === 'verified'
                                ? 'text-cyber-green bg-cyber-green/10 border-cyber-green/25'
                                : 'text-zinc-400 bg-zinc-900 border-zinc-800'
                            }`}
                          >
                            {template.maturity}
                          </span>
                        )}
                        {isSelected && <span className="w-1.5 h-1.5 bg-cyber-green rounded-full motion-safe:animate-pulse" />}
                      </span>
                    </span>
                    <span className="block font-bold text-sm text-zinc-100">{template.name}</span>
                    <span className="block text-xs text-zinc-400 line-clamp-1 mt-1">{template.description}</span>
                  </button>
                );
              })
            )}
          </div>

          <div className="w-full min-w-0 lg:w-3/5 flex flex-col gap-6 bg-zinc-900/30 p-4 sm:p-6 rounded-xl border border-zinc-800 lg:max-h-[500px] lg:overflow-y-auto wrap-anywhere custom-scrollbar">
            {selectedTemplate ? (
              <div className="flex flex-col gap-6 h-full justify-between">
                <div className="space-y-4">
                  <p className="text-xs text-zinc-400">Preview edits apply only when you load this template.</p>
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                    <div className="flex-1 min-w-0 w-full">
                      <span className="mono-label text-[10px] text-zinc-400">Template name</span>
                      <input
                        aria-label="Template name"
                        required
                        aria-invalid={!selectedTemplate.name.trim()}
                        className="bg-transparent text-lg font-bold text-white border-b border-zinc-800 hover:border-zinc-700 focus:border-cyber-green outline-none w-full pb-1 mt-1"
                        value={selectedTemplate.name}
                        onChange={e => onUpdateSelectedTemplate('name', e.target.value)}
                      />
                      {!selectedTemplate.name.trim() && <p className="text-xs text-red-300">Enter a template name to continue.</p>}
                    </div>
                    <div className="sm:text-right">
                      <span className="mono-label text-[10px] text-zinc-500 block">Industry</span>
                      <span className="text-[10px] font-mono text-cyber-green uppercase tracking-tighter bg-cyber-green/5 px-2 py-0.5 rounded border border-cyber-green/10 inline-block mt-1">
                        {selectedTemplate.industry}
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="mono-label text-[10px] text-zinc-500">Description</span>
                    <textarea
                      aria-label="Template description"
                      className="w-full bg-zinc-950/60 border border-zinc-800 rounded-lg p-3 text-xs text-zinc-300 focus:border-cyber-green outline-none min-h-[60px] resize-y mt-1"
                      value={selectedTemplate.description}
                      onChange={e => onUpdateSelectedTemplate('description', e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className="mono-label text-[10px] text-zinc-500">Repository Path</span>
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-400 font-mono mt-1">
                        {selectedTemplate.path}
                      </div>
                    </div>
                    <div>
                      <span className="mono-label text-[10px] text-zinc-500">Default Company Size</span>
                      <div className="bg-zinc-950/60 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-400 font-mono mt-1">
                        {selectedTemplate.company_size || 25} Seats
                      </div>
                    </div>
                  </div>

                  <div>
                    <span className="mono-label text-[10px] text-zinc-500 block mb-2">Agents & Roster configuration</span>
                    {isLoadingSwarmDetails ? (
                      <div className="text-xs text-zinc-400 font-mono py-2 motion-safe:animate-pulse flex items-center gap-2">
                        <div aria-hidden="true" className="w-3.5 h-3.5 border-2 border-zinc-800 border-t-cyber-green rounded-full motion-safe:animate-spin" />
                        Fetching roster details from repository...
                      </div>
                    ) : swarmLoadError ? (
                      <div className="p-3 rounded-lg bg-red-950/40 border border-red-900/60 text-red-300 text-xs space-y-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <AlertCircle className="w-4 h-4 text-red-400" />
                          <span>Failed to load blueprint</span>
                        </div>
                        <p className="text-[11px] text-red-300/80">{swarmLoadError}</p>
                        <button
                          type="button"
                          onClick={() => onRetryFetch(selectedTemplate.path)}
                          className="px-3 py-1 rounded bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-zinc-300 text-[11px] font-mono cursor-pointer"
                        >
                          Retry Fetch
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {loadedSwarmDetails?.roster && loadedSwarmDetails.roster.length > 0 ? (
                          loadedSwarmDetails.roster.map((agent: Agent, idx: number) => (
                            <div key={idx} className="bg-zinc-950 border border-zinc-800 p-3 rounded-lg flex flex-wrap gap-2 justify-between items-center text-xs">
                              <div className="text-left">
                                <div className="font-bold text-zinc-200">{agent.name || agent.id}</div>
                                <div className="text-zinc-500 font-mono text-[10px] mt-0.5">{agent.role || 'Specialist'}</div>
                              </div>
                              <span className="text-[9px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded">
                                {agent.model || 'gemma4:31b-cloud'}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="text-zinc-500 text-xs font-mono italic">No loaded roster details</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-zinc-850 flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => onLoadTemplate(false)}
                    disabled={!canLoad}
                    className="focus-sovereign bg-zinc-900 text-zinc-200 border border-zinc-700 font-semibold text-xs px-4 py-2.5 rounded-lg hover:bg-zinc-800 hover:text-white transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Customize from Step 1
                  </button>
                  <button
                    type="button"
                    onClick={() => onLoadTemplate(true)}
                    disabled={!canLoad}
                    className="focus-sovereign bg-cyber-green text-zinc-950 font-bold text-xs px-5 py-2.5 rounded-lg hover:bg-cyber-green-light transition-all cursor-pointer flex items-center gap-1.5 shadow-md shadow-cyber-green/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Download className="w-3.5 h-3.5" /> Load into Swarm Architect
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
                <Cpu className="w-10 h-10 text-zinc-700 mb-3" />
                <p className="text-zinc-500 text-sm">Select a template from the list to preview details or load it into Swarm Architect.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
