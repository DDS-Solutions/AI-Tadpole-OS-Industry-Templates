import { Building2, Users, Sparkles, Check } from 'lucide-react';
import type { CompanyInfo, IndustryItem } from '../../types';
import { getGoalsForIndustry, getDefaultGoalsForIndustry } from '../../utils/catalogHelpers';
import { getCompanySizeOptions } from '../../constants/companySizes';
import HelpTip from '../HelpTip';

interface Step1BusinessBriefProps {
  companyInfo: CompanyInfo;
  setCompanyInfo: (info: CompanyInfo) => void;
  dynamicIndustries: IndustryItem[];
  onRecommendTeam: () => void;
  hasExistingTeam?: boolean;
  isCatalogLoading?: boolean;
  catalogLoadError?: string | null;
  hasRecommendations?: boolean;
}

export default function Step1_BusinessBrief({
  companyInfo,
  setCompanyInfo,
  dynamicIndustries,
  onRecommendTeam,
  hasExistingTeam = false,
  isCatalogLoading = false,
  catalogLoadError = null,
  hasRecommendations = true,
}: Step1BusinessBriefProps) {
  const selectedGoals = companyInfo.goals || [];
  const activeIndustryKey = companyInfo.industryPath || companyInfo.industry;
  const availableGoals = getGoalsForIndustry(activeIndustryKey);

  const isGoalSelected = (goalId: string) => {
    if (selectedGoals.includes(goalId)) return true;
    if (goalId === 'fs-dispatch-coordination' && selectedGoals.includes('scheduling')) return true;
    if (goalId === 'fs-estimate-quoting' && selectedGoals.includes('quoting')) return true;
    if (goalId === 'fs-customer-care' && selectedGoals.includes('customer-follow-up')) return true;
    return false;
  };

  const toggleGoal = (goalId: string) => {
    const isSelected = isGoalSelected(goalId);
    let updated: string[];
    if (isSelected) {
      updated = selectedGoals.filter(id => {
        if (id === goalId) return false;
        if (goalId === 'fs-dispatch-coordination' && id === 'scheduling') return false;
        if (goalId === 'fs-estimate-quoting' && id === 'quoting') return false;
        if (goalId === 'fs-customer-care' && id === 'customer-follow-up') return false;
        return true;
      });
    } else {
      // Clean up conflicting alias goals when adding a new selection (Finding #11)
      const cleaned = selectedGoals.filter(id => {
        if (goalId === 'fs-dispatch-coordination' && id === 'scheduling') return false;
        if (goalId === 'scheduling' && id === 'fs-dispatch-coordination') return false;
        if (goalId === 'fs-estimate-quoting' && id === 'quoting') return false;
        if (goalId === 'quoting' && id === 'fs-estimate-quoting') return false;
        if (goalId === 'fs-customer-care' && id === 'customer-follow-up') return false;
        if (goalId === 'customer-follow-up' && id === 'fs-customer-care') return false;
        return true;
      });
      updated = [...cleaned, goalId];
    }
    setCompanyInfo({
      ...companyInfo,
      goals: updated,
    });
  };

  const handleIndustryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = e.target.value;
    const match = dynamicIndustries.find(i => i.name === selected);
    const targetPath = match?.path || selected.toLowerCase().replace(/\s+/g, '-');
    const newAvailableGoals = getGoalsForIndustry(targetPath || selected);
    const availableGoalIds = new Set(newAvailableGoals.map(g => g.id));
    
    // Preserve overlapping valid selections instead of silently wiping (Finding #10)
    const preservedGoals = selectedGoals.filter(gId => availableGoalIds.has(gId));
    const defaultTop3 = getDefaultGoalsForIndustry(targetPath || selected);
    const updatedGoals = preservedGoals.length > 0 ? preservedGoals : defaultTop3;

    setCompanyInfo({
      ...companyInfo,
      industry: selected,
      industryPath: targetPath,
      goals: updatedGoals,
    });
  };

  const hasIdentity = companyInfo.name.trim() !== '' && companyInfo.industry.trim() !== '';
  const canRecommend = selectedGoals.length > 0 && !isCatalogLoading && !catalogLoadError && hasRecommendations;
  const canProceed = hasIdentity && (hasExistingTeam || canRecommend);
  const actionHint = !hasIdentity
    ? 'Enter your business name and industry to continue.'
    : hasExistingTeam
    ? 'Your current team and playbooks will be preserved.'
    : selectedGoals.length === 0
    ? 'Select at least one task to recommend a team.'
    : isCatalogLoading
    ? 'Loading the specialist catalog…'
    : catalogLoadError
    ? 'The specialist catalog is unavailable. Retry loading it above.'
    : !hasRecommendations
    ? 'No specialists match these tasks. Choose another task or browse the catalog.'
    : 'Ready to recommend your specialist team.';

  return (
    <div className="w-full sovereign-panel p-8 space-y-8 animate-fadeIn">
      <div>
        <div className="flex items-center gap-2 text-cyber-green text-xs font-mono uppercase tracking-wider mb-1">
          <Building2 className="w-4 h-4" />
          <span>Step 1 of 4: Business Brief</span>
        </div>
        <h2 className="text-2xl font-bold text-white">Tell us about your business</h2>
        <p className="text-sm text-zinc-400 mt-1">
          Provide basic details so we can configure and recommend a tailored AI team for your workflow.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="guided-business-name" className="block text-xs font-semibold uppercase text-zinc-400 mb-2">
            Business or Team Name <span className="text-cyber-green">*</span>
          </label>
          <input
            id="guided-business-name"
            autoComplete="organization"
            required
            className="focus-sovereign w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 focus:border-cyber-green outline-none transition-colors text-white placeholder-zinc-600 text-sm"
            placeholder="e.g. Apex Plumbing & HVAC"
            value={companyInfo.name}
            onChange={e => setCompanyInfo({ ...companyInfo, name: e.target.value })}
          />
        </div>

        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <label htmlFor="guided-business-industry" className="block text-xs font-semibold uppercase text-zinc-400">
              Industry Sector <span className="text-cyber-green">*</span>
            </label>
            <HelpTip
              label="Industry Sector"
              title="Industry-Tailored Specialists & Playbooks"
              description="Matches your business with domain-specific goals, vetted specialist personas, and starter operating procedures."
            />
          </div>
          <select
            id="guided-business-industry"
            required
            className="focus-sovereign w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 focus:border-cyber-green outline-none text-white text-sm cursor-pointer"
            value={companyInfo.industry}
            onChange={handleIndustryChange}
          >
            <option value="" disabled>Select your industry</option>
            {dynamicIndustries.map(ind => (
              <option key={ind.name} value={ind.name}>{ind.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <div className="flex items-center gap-1.5 mb-2">
            <label htmlFor="guided-company-size" className="block text-xs font-semibold uppercase text-zinc-400">
              Company Size (Employees)
            </label>
            <HelpTip
              label="Company Size"
              title="Team Sizing & Delegation Scope"
              description="Adjusts the recommended number of specialists and supervisor delegation structure based on your organization's scale."
            />
          </div>
          <div className="relative">
            <Users className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="guided-company-size"
              className="focus-sovereign w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-3.5 focus:border-cyber-green outline-none text-white text-sm cursor-pointer"
              value={companyInfo.size || '25'}
              onChange={e => setCompanyInfo({ ...companyInfo, size: e.target.value })}
            >
              {getCompanySizeOptions(companyInfo.size).map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="md:col-span-2">
          <label htmlFor="guided-business-description" className="block text-xs font-semibold uppercase text-zinc-400 mb-2">
            Optional Business Description
          </label>
          <input
            id="guided-business-description"
            className="focus-sovereign w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 focus:border-cyber-green outline-none transition-colors text-white placeholder-zinc-600 text-sm"
            placeholder="e.g. Commercial and residential emergency dispatch and maintenance contracts"
            value={companyInfo.description}
            onChange={e => setCompanyInfo({ ...companyInfo, description: e.target.value })}
          />
        </div>
      </div>

      {/* Goal Selector */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 id="guided-goals-label" className="block text-xs font-semibold uppercase text-zinc-400">
            What kind of work would you like help with? <span className="text-zinc-500 text-xs font-normal">(Select all that apply)</span>
          </h3>
          <span className="text-xs text-cyber-green/80 font-mono">
            {availableGoals.length} tasks tailored for {companyInfo.industry || 'general operations'}
          </span>
        </div>
        <div role="group" aria-labelledby="guided-goals-label" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {availableGoals.map(goal => {
            const isSelected = isGoalSelected(goal.id);
            return (
              <button
                type="button"
                key={goal.id}
                onClick={() => toggleGoal(goal.id)}
                aria-pressed={isSelected}
                className={`focus-sovereign w-full p-4 rounded-xl border transition-all cursor-pointer select-none flex flex-col justify-between text-left ${
                  isSelected
                    ? 'bg-cyber-green/10 border-cyber-green text-white shadow-sm'
                    : 'bg-zinc-950/70 border-zinc-800/80 hover:border-zinc-700 text-zinc-300'
                }`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span>
                    <span className="text-sm font-semibold flex items-center gap-1.5">
                      {goal.label}
                    </span>
                    <span className="inline-block px-1.5 py-0.5 mt-1 rounded text-[10px] font-mono uppercase tracking-wider bg-zinc-800/80 text-zinc-400 border border-zinc-700/50">
                      {goal.category}
                    </span>
                    <span className="block text-xs text-zinc-400 mt-1.5 leading-snug">
                      {goal.description}
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? 'bg-cyber-green border-cyber-green text-zinc-950'
                        : 'border-zinc-700 bg-zinc-900'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Footer */}
      <div className="pt-6 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <span role="status" className="text-xs text-zinc-400">
          {actionHint}
        </span>
        <button
          type="button"
          onClick={onRecommendTeam}
          disabled={!canProceed}
          data-tooltip={hasExistingTeam ? 'Keep your current roster and continue to Step 2' : 'Generate recommended specialists aligned to your selected goals'}
          className={`focus-sovereign px-6 py-3 rounded-xl font-semibold text-sm transition-all flex items-center gap-2 cursor-pointer shadow-md ${
            canProceed
              ? 'bg-cyber-green hover:bg-cyber-green-light text-zinc-950 shadow-cyber-green/20'
              : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          {hasExistingTeam ? 'Continue with Current Team' : isCatalogLoading ? 'Loading Specialists…' : 'Recommend a Team'}
        </button>
      </div>
    </div>
  );
}
