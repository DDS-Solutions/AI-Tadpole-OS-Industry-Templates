import { Globe, Zap, Shield } from 'lucide-react';
import { INDUSTRY_CODES_MAP } from '../../constants';
import { getCompanySizeOptions } from '../../constants/companySizes';
import type { CompanyInfo, IndustryItem, TemplateItem } from '../../types';

interface Step1Props {
  companyInfo: CompanyInfo;
  setCompanyInfo: (info: CompanyInfo) => void;
  dynamicIndustries: IndustryItem[];
  dynamicRegistry: TemplateItem[];
  selectedTemplateId: string | null;
  setSelectedTemplateId: (id: string | null) => void;
  isCustomIndustry: boolean;
  setIsCustomIndustry: (val: boolean) => void;
  customIndustryName: string;
  setCustomIndustryName: (val: string) => void;
  customIndustryPath: string;
  setCustomIndustryPath: (val: string) => void;
  showCustomCodeInput: boolean;
  setShowCustomCodeInput: (val: boolean) => void;
  onAiAssist: () => void;
  isCatalogLoading?: boolean;
  catalogLoadError?: string | null;
  onLoadSwarmDetails: (path: string) => void;
  onNext: () => void;
}

export default function Step1_CompanyMission({
  companyInfo,
  setCompanyInfo,
  dynamicIndustries,
  dynamicRegistry,
  selectedTemplateId,
  setSelectedTemplateId,
  isCustomIndustry,
  setIsCustomIndustry,
  customIndustryName,
  setCustomIndustryName,
  customIndustryPath,
  setCustomIndustryPath,
  showCustomCodeInput,
  setShowCustomCodeInput,
  onAiAssist,
  isCatalogLoading,
  catalogLoadError,
  onLoadSwarmDetails,
  onNext
}: Step1Props) {
  return (
    <div
      data-tooltip="Phase 1: Configures your organization's metadata, NAICS/SIC industry code classification, and target directory paths."
      className="w-full sovereign-panel p-5 sm:p-8 animate-fadeIn"
    >
      <div className="flex items-center gap-3 mb-6 text-cyber-green">
        <Globe className="w-5 h-5 shrink-0" />
        <div>
          <h2 className="font-bold text-lg text-white" data-tooltip="The baseline settings of the swarm identity and directory path settings.">
            Phase 1: Identity
          </h2>
          <p className="text-xs font-mono text-zinc-500">Pulse configuration & package metadata</p>
        </div>
      </div>

      <div className="space-y-6">
        <div>
          <label htmlFor="advanced-company-name" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="Specify the primary organization or business name associated with this multi-agent swarm blueprint.">Company / Swarm Name</label>
          <input
            id="advanced-company-name"
            autoComplete="organization"
            required
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none transition-colors text-zinc-300"
            placeholder="e.g. My Enterprise Swarm"
            value={companyInfo.name}
            onChange={e => setCompanyInfo({...companyInfo, name: e.target.value})}
          />
        </div>

        {isCustomIndustry && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 bg-zinc-950 border border-zinc-800 rounded-lg">
            <div>
              <label htmlFor="advanced-custom-industry" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="Set the custom industry sector label if not matching the pre-defined catalog options.">Custom Industry Name</label>
              <input
                id="advanced-custom-industry"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none transition-colors text-zinc-300"
                placeholder="e.g. Biotech Research"
                value={customIndustryName}
                onChange={e => {
                  setCustomIndustryName(e.target.value);
                  const autoPath = e.target.value.toLowerCase().replace(/ & /g, '-').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
                  setCustomIndustryPath(autoPath);
                  setCompanyInfo({
                    ...companyInfo,
                    industry: e.target.value,
                    industryPath: autoPath
                  });
                }}
              />
            </div>
            <div>
              <label htmlFor="advanced-custom-directory" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="The relative directory name that will store agent configuration profiles inside the repository.">Custom Target Directory Path</label>
              <input
                id="advanced-custom-directory"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none transition-colors text-zinc-300"
                placeholder="e.g. biotech"
                value={customIndustryPath}
                onChange={e => {
                  setCustomIndustryPath(e.target.value);
                  setCompanyInfo({
                    ...companyInfo,
                    industryPath: e.target.value
                  });
                }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="advanced-industry" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="Choose from pre-defined industry templates to populate standard playbook steps and agent configurations.">Industry / Sector</label>
            <select
              id="advanced-industry"
              required
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none text-zinc-300 cursor-pointer"
              value={isCustomIndustry ? "CUSTOM" : companyInfo.industry}
              onChange={e => {
                if (e.target.value === "CUSTOM") {
                  setIsCustomIndustry(true);
                  setCompanyInfo({
                    ...companyInfo,
                    industry: customIndustryName,
                    industryPath: customIndustryPath
                  });
                } else {
                  setIsCustomIndustry(false);
                  const match = dynamicIndustries.find(i => i.name === e.target.value);
                  const defaultCode = e.target.value ? (INDUSTRY_CODES_MAP[e.target.value]?.[0]?.code || '') : '';
                  setShowCustomCodeInput(false);
                  setCompanyInfo({
                    ...companyInfo,
                    industry: e.target.value,
                    industryPath: match?.path || '',
                    industryCode: defaultCode
                  });
                }
              }}
            >
              <option value="">Select Industry...</option>
              {dynamicIndustries.map(i => (
                <option key={i.path} value={i.name}>{i.name}</option>
              ))}
              <option value="CUSTOM">+ Add Custom Industry...</option>
            </select>
          </div>
          <div>
            <label htmlFor="advanced-industry-code" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="Standardized industry registry code (North American Industry Classification System) for template matching.">NAICS / SIC Code</label>
            {(() => {
              const codes = INDUSTRY_CODES_MAP[companyInfo.industry] || [];
              const isCodeCustom = companyInfo.industryCode !== '' && !codes.some(c => c.code === companyInfo.industryCode);
              const showInput = codes.length === 0 || showCustomCodeInput || isCodeCustom;

              if (companyInfo.industry && codes.length > 0) {
                return (
                  <div className="flex flex-col md:flex-row gap-3">
                    <select
                      id="advanced-industry-code"
                      className="min-w-0 flex-1 bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none text-zinc-300 cursor-pointer"
                      value={(showCustomCodeInput || isCodeCustom) ? "CUSTOM" : companyInfo.industryCode}
                      onChange={e => {
                        if (e.target.value === "CUSTOM") {
                          setShowCustomCodeInput(true);
                          setCompanyInfo({...companyInfo, industryCode: ''});
                        } else {
                          setShowCustomCodeInput(false);
                          setCompanyInfo({...companyInfo, industryCode: e.target.value});
                        }
                      }}
                    >
                      <option value="">Select Code...</option>
                      {codes.map(c => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                      <option value="CUSTOM">Custom Code...</option>
                    </select>

                    {showInput && (
                      <input
                        id="advanced-custom-industry-code"
                        aria-label="Custom NAICS or SIC code"
                        className="min-w-0 flex-1 bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none transition-colors text-zinc-300"
                        placeholder="Enter Custom Code..."
                        value={companyInfo.industryCode}
                        onChange={e => setCompanyInfo({...companyInfo, industryCode: e.target.value})}
                      />
                    )}
                  </div>
                );
              } else {
                return (
                  <input
                    id="advanced-industry-code"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none transition-colors text-zinc-300"
                    placeholder="e.g. 541511"
                    value={companyInfo.industryCode}
                    onChange={e => setCompanyInfo({...companyInfo, industryCode: e.target.value})}
                  />
                );
              }
            })()}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
             <div className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="The exact relative folder destination inside the cloned repository context.">Target Repo Path</div>
             <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-3 text-zinc-400 flex items-center gap-2">
               <Shield className="w-3 h-3 text-cyber-green" />
               {companyInfo.industryPath || 'select-industry'}/
             </div>
          </div>
          <div>
            <label htmlFor="advanced-company-size" className="block text-xs font-mono uppercase text-zinc-500 mb-2">Company Size (Employees)</label>
            <select
              id="advanced-company-size"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 focus:border-cyber-green outline-none text-zinc-300 cursor-pointer"
              value={companyInfo.size}
              onChange={e => setCompanyInfo({...companyInfo, size: e.target.value})}
            >
              {getCompanySizeOptions(companyInfo.size).map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}{opt.value === companyInfo.size && !['5', '25', '50', '100', '500'].includes(opt.value) ? ' (Current size)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="advanced-company-description" className="block text-xs font-mono uppercase text-zinc-400 mb-2">What does your company do?</label>
          <div>
            <textarea
              id="advanced-company-description"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 min-h-[100px] focus:border-cyber-green outline-none text-zinc-300"
              placeholder="Describe your core business..."
              value={companyInfo.description}
              onChange={e => setCompanyInfo({...companyInfo, description: e.target.value})}
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p id="suggest-help" className="text-xs text-zinc-400 leading-relaxed flex-1 min-w-40">
                {catalogLoadError ? 'Retry loading the specialist catalog above to get suggestions.'
                  : 'Suggest a team using your industry, goals and company size. Your existing mission is preserved.'}
              </p>
              <button
                type="button"
                onClick={onAiAssist}
                disabled={isCatalogLoading || Boolean(catalogLoadError)}
                aria-describedby="suggest-help"
                aria-busy={isCatalogLoading}
                className="focus-sovereign bg-cyber-green/10 text-cyber-green hover:bg-cyber-green/20 px-4 min-h-11 rounded-lg border border-cyber-green/30 flex items-center gap-2 text-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Zap className="w-4 h-4" /> {isCatalogLoading ? 'Loading specialists…' : 'AI Suggest'}
              </button>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="advanced-mission" className="block text-xs font-mono uppercase text-zinc-500 mb-2 cursor-help" data-tooltip="The core mandate or strategic goal defining the swarm's overarching purpose.">Mission Objective</label>
          <textarea
            id="advanced-mission"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 min-h-[60px] focus:border-cyber-green outline-none text-zinc-300"
            placeholder="The core goal of this swarm..."
            value={companyInfo.mission}
            onChange={e => setCompanyInfo({...companyInfo, mission: e.target.value})}
          />
        </div>
      </div>

      {/* Preset Swarms Registry */}
      {dynamicRegistry.filter(t => t.industry.toLowerCase() === companyInfo.industry.toLowerCase()).length > 0 && (
        <div className="mt-8 pt-8 border-t border-zinc-900/60" style={{ borderColor: 'color-mix(in srgb, var(--color-zinc-800) 25%, transparent)' }}>
          <h3 id="advanced-template-bases" className="block text-xs font-mono uppercase text-zinc-500 mb-3 cursor-help" data-tooltip="Pick a pre-assembled role layout to auto-configure this swarm.">Select Swarm Template Base</h3>
          <div role="group" aria-labelledby="advanced-template-bases" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {dynamicRegistry
              .filter(t => t.industry.toLowerCase() === companyInfo.industry.toLowerCase())
              .map(t => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => {
                    setSelectedTemplateId(t.id);
                    onLoadSwarmDetails(t.path);
                  }}
                  aria-pressed={selectedTemplateId === t.id}
                  className={`w-full p-4 rounded-xl border sovereign-transition cursor-pointer text-left ${
                    selectedTemplateId === t.id
                      ? 'bg-zinc-900 border-cyber-green/50 text-white'
                      : 'bg-zinc-950/40 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="block font-bold text-xs text-zinc-200">{t.name}</span>
                  <span className="block text-[10px] text-zinc-400 mt-1.5 leading-relaxed">{t.description}</span>
                </button>
              ))
            }
          </div>
        </div>
      )}

      <div className="mt-8 sm:mt-12 flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onNext}
          disabled={!companyInfo.name.trim() || !companyInfo.industry.trim()}
          className="w-full sm:w-auto bg-neural-pulse text-zinc-950 font-bold px-8 py-3 rounded-lg hover:bg-white disabled:opacity-50 transition-all cursor-pointer"
        >
          Next Architecture
        </button>
      </div>
    </div>
  );
}
