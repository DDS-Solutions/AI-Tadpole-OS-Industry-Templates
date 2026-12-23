import { useId, useState } from 'react';
import { Sliders, Shield, Terminal, FileText, AlertTriangle } from 'lucide-react';
import { useDialog } from './useDialog';
import HelpTip from '../HelpTip';
import { DialogHeader } from './DialogHeader';
import { DialogFooter } from './DialogFooter';
import type { Agent, WorkflowItem } from '../../types';
import { tryNormalizeId } from '../../utils/validation';
import { CANONICAL_CAPABILITIES, type CapabilityItem } from '../../constants/capabilities';
import { DEFAULT_MODEL_SLOTS } from '../../constants/_generatedContract';
import { normalizeAgentColor } from '../../utils/agentHelpers';

interface AgentEditorProps {
  agent: Agent;
  rosterAgents?: Agent[];
  workflows?: WorkflowItem[];
  onClose: () => void;
  onSave: (updatedAgent: Agent) => void;
}

export default function AgentEditor({ agent, rosterAgents = [], workflows = [], onClose, onSave }: AgentEditorProps) {
  const dialogRef = useDialog(onClose);
  const fieldId = useId();
  const [name, setName] = useState(agent.name);
  const [role, setRole] = useState(agent.role);
  const [model, setModel] = useState(agent.model || DEFAULT_MODEL_SLOTS.primary.model_id);
  const [provider, setProvider] = useState(agent.provider || '');
  const [supervisor, setSupervisor] = useState(agent.supervisor);
  const [priority, setPriority] = useState(agent.priority);
  const [prompt, setPrompt] = useState(agent.prompt);
  const [description, setDescription] = useState(agent.description || '');
  const [department, setDepartment] = useState(agent.department || 'Operations');
  const [emoji, setEmoji] = useState(agent.emoji || '🤖');
  const [color, setColor] = useState(() => normalizeAgentColor(agent.color));
  const [selectedSkills, setSelectedSkills] = useState<string[]>(
    agent.skills && agent.skills.length > 0 ? agent.skills : ['read_file'],
  );
  const [mcpTools, setMcpTools] = useState((agent.mcpTools || []).join(', '));
  const [requiresOversight, setRequiresOversight] = useState(agent.requiresOversight || false);
  const [assigned, setAssigned] = useState(agent.workflows ?? []);
  const executable = workflows.filter(w => !w.isOkfPlaybook);
  const missing = assigned.filter(id => !executable.some(w => tryNormalizeId(w.id) === tryNormalizeId(id)));

  const dangerousSkillSelected = selectedSkills.some(value =>
    ['write_file', 'delete_file', 'execute_shell', 'shell', 'terminal'].includes(value),
  );

  const toggleCapability = (cap: CapabilityItem) => {
    const isSelected = selectedSkills.includes(cap.id);
    let nextSkills: string[];

    if (isSelected) {
      nextSkills = selectedSkills.filter(id => id !== cap.id);
      if (cap.companionMarker) {
        nextSkills = nextSkills.filter(id => id !== cap.companionMarker);
      }
    } else {
      nextSkills = [...selectedSkills, cap.id];
      if (cap.companionMarker && !nextSkills.includes(cap.companionMarker)) {
        nextSkills.push(cap.companionMarker);
      }
    }
    setSelectedSkills(nextSkills);
  };

  const validColor = /^#[0-9a-f]{6}$/i.test(color);
  const activeCapabilityCount = CANONICAL_CAPABILITIES.filter(cap => selectedSkills.includes(cap.id)).length;
  const canSave = Boolean(name.trim() && role.trim() && model.trim() && department.trim() && description.trim() && prompt.trim() && prompt.length <= 800 && validColor);

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      ...agent,
      name: name.trim(),
      role: role.trim(),
      model: model.trim(),
      provider: provider.trim() || undefined,
      prompt,
      description: description.trim(),
      department: department.trim(),
      emoji,
      color,
      skills: selectedSkills,
      workflows: assigned,
      mcpTools: mcpTools.split(',').map(value => value.trim()).filter(Boolean),
      requiresOversight: requiresOversight || dangerousSkillSelected || (department.trim().toLowerCase() === 'plane 2: smb-digital-twin'),
      supervisor,
      priority,
      vibe: agent.vibe,
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${fieldId}-title`}
      aria-describedby={`${fieldId}-summary`}
      className="sovereign-dialog sovereign-panel w-[calc(100%-2rem)] max-w-3xl h-[85dvh] max-h-[calc(100dvh-2rem)] bg-zinc-900 border-zinc-800 overflow-hidden"
    >
      <form
        onSubmit={event => { event.preventDefault(); handleSave(); }}
        className="flex flex-col flex-1 min-h-0"
      >
        <DialogHeader
        id={`${fieldId}-title`}
        summaryId={`${fieldId}-summary`}
        title="Configure Agent Prompt"
        summary="Name, role, department, description, and instructions are required."
        icon={<Sliders className="w-5 h-5 shrink-0 text-cyber-green" style={{ color: validColor ? color : undefined }} />}
        onClose={onClose}
        closeAriaLabel="Close agent editor"
        borderColor="color-mix(in srgb, var(--color-zinc-800) 40%, transparent)"
      />

      {/* Scrollable Form Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-6">

        {/* Name, Emoji, Color Group */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor={`${fieldId}-name`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Agent Name</label>
            <input
              type="text"
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none"
              id={`${fieldId}-name`}
              autoFocus
              required
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-emoji`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Emoji Icon</label>
            <input
              type="text"
              maxLength={16}
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 text-center focus:border-cyber-green outline-none"
              id={`${fieldId}-emoji`}
              value={emoji}
              onChange={e => setEmoji(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-color`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Accent Hex Color</label>
            <div className="flex gap-2 items-center">
              <input
                type="color"
                aria-label="Choose agent accent color"
                className="focus-sovereign shrink-0 w-11 h-11 bg-zinc-950 border border-zinc-800 rounded cursor-pointer p-0.5"
                value={validColor ? color : "#22c55e"}
                onChange={e => setColor(e.target.value)}
              />
              <input
                type="text"
                id={`${fieldId}-color`}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={!validColor}
                aria-describedby={!validColor ? `${fieldId}-color-error` : undefined}
                pattern="#[0-9a-fA-F]{6}"
                className="focus-sovereign flex-1 min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 font-mono focus:border-cyber-green outline-none"
                value={color}
                onChange={e => setColor(e.target.value)}
              />
            </div>
            {!validColor && <p id={`${fieldId}-color-error`} className="mt-1.5 text-xs text-danger">Use a six-digit hex color, such as #22c55e.</p>}
          </div>
        </div>

        {/* Role, Department, Model Group */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor={`${fieldId}-role`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Role / Vibe</label>
            <input
              type="text"
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none"
              placeholder="e.g. Frontend UI Engineer"
              id={`${fieldId}-role`}
              required
              value={role}
              onChange={e => setRole(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${fieldId}-department`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Department</label>
            <input
              type="text"
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none"
              placeholder="e.g. Engineering"
              id={`${fieldId}-department`}
              required
              value={department}
              onChange={e => setDepartment(e.target.value)}
            />
            {department.trim().toLowerCase() === 'plane 2: smb-digital-twin' && (
              <p className="mt-1 text-[10px] text-amber-400 font-mono">Plane 2: SMB-Digital-Twin (FR-11 Firewall: shell/destructive barred, oversight enforced)</p>
            )}
          </div>
          <div>
            <label htmlFor={`${fieldId}-model`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">LLM Model</label>
            <input
              type="text"
              list={`${fieldId}-model-presets`}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none"
              placeholder="e.g. gemma4:31b or custom Ollama tag"
              id={`${fieldId}-model`}
              required
              value={model}
              onChange={e => setModel(e.target.value)}
            />
            <datalist id={`${fieldId}-model-presets`}>
              <option value="gemma4:31b">Default Open Sovereign</option>
              <option value="gemma4:31b-cloud">Ollama-Cloud Sovereign</option>
              <option value="gemma4:e4b">Local Edge Ollama</option>
              <option value="gemini-2.5-pro">Google Gemini 2.5 Pro</option>
              <option value="gemini-2.0-flash">Google Gemini 2.0 Flash</option>
              <option value="gemini-1.5-pro">Google Gemini 1.5 Pro</option>
              <option value="gemini-1.5-flash">Google Gemini 1.5 Flash</option>
              <option value="gpt-4o">OpenAI GPT-4o</option>
              <option value="claude-3-7-sonnet">Anthropic Claude 3.7 Sonnet</option>
              <option value="deepseek-r1">DeepSeek R1</option>
              <option value="mistral-large-latest">Mistral Large</option>
              <option value="llama-3.3-70b-versatile">Groq Llama 3.3 70B</option>
            </datalist>
          </div>
        </div>

        {/* Provider Override */}
        <div>
          <label htmlFor={`${fieldId}-provider`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Model Provider</label>
          <select
            className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none cursor-pointer"
            id={`${fieldId}-provider`}
            value={provider}
            onChange={e => setProvider(e.target.value)}
          >
            <option value="">Auto-detect from model ID (Recommended)</option>
            <option value="google">google (Gemini / Gemma Default)</option>
            <option value="ollama">ollama (Local Sovereign Runtime)</option>
            <option value="ollama-cloud">ollama-cloud (Sovereign Cloud)</option>
            <option value="openai">openai (OpenAI / Compatible)</option>
            <option value="anthropic">anthropic (Claude)</option>
            <option value="groq">groq (Groq LPU)</option>
            <option value="deepseek">deepseek (DeepSeek)</option>
            <option value="mistral">mistral (Mistral AI)</option>
            <option value="openrouter">openrouter (OpenRouter)</option>
            <option value="xai">xai (xAI Grok)</option>
            <option value="perplexity">perplexity (Perplexity)</option>
            <option value="fireworks">fireworks (Fireworks AI)</option>
            <option value="together">together (Together AI)</option>
            <option value="cerebras">cerebras (Cerebras)</option>
            <option value="inception">inception (Inception)</option>
          </select>
        </div>

        {/* Supervisor & Priority Hierarchy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label htmlFor={`${fieldId}-supervisor`} className="block text-[10px] font-mono text-zinc-400 uppercase">Supervisor (DAG Coordinator)</label>
              <HelpTip
                label="Supervisor"
                title="Execution DAG Coordinator"
                description="Automatic follows the team hierarchy. Choose Root Coordinator to lead the team, or select the agent this specialist reports to."
              />
            </div>
            <select
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none cursor-pointer"
              id={`${fieldId}-supervisor`}
              value={supervisor === undefined ? ':auto' : supervisor ?? ''}
              onChange={e => setSupervisor(e.target.value === ':auto' ? undefined : e.target.value || null)}
            >
              <option value=":auto">Automatic (Follow team hierarchy)</option>
              <option value="">Root Coordinator</option>
              {supervisor && !rosterAgents.some(a => a.id === supervisor && a.id !== agent.id) && (
                <option value={supervisor} disabled>Invalid supervisor ({supervisor})</option>
              )}
              {rosterAgents
                .filter(candidate => candidate.id !== agent.id)
                .map(candidate => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} ({candidate.id})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-1.5">
              <label htmlFor={`${fieldId}-priority`} className="block text-[10px] font-mono text-zinc-400 uppercase">Roster Priority</label>
              <HelpTip
                label="Roster Priority"
                title="Scheduling Weight & Primary Alpha"
                description="Controls scheduling priority in AI-TadPole-OS. When no explicit root is set, a critical agent is selected as the primary coordinator."
              />
            </div>
            <select
              className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none cursor-pointer"
              id={`${fieldId}-priority`}
              value={priority ?? ''}
              onChange={e => setPriority((e.target.value || undefined) as Agent['priority'])}
            >
              <option value="">Automatic (Based on role)</option>
              <option value="critical">critical (Primary Alpha / Coordinator)</option>
              <option value="high">high</option>
              <option value="normal">normal</option>
              <option value="low">low</option>
            </select>
          </div>
        </div>

        {/* Short Description */}
        <div>
          <label htmlFor={`${fieldId}-description`} className="block text-[10px] font-mono text-zinc-400 uppercase mb-1.5">Short Description / Purpose</label>
          <input
            type="text"
            className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 focus:border-cyber-green outline-none"
            placeholder="Describe what this agent handles within the swarm..."
            id={`${fieldId}-description`}
            required
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
        </div>

        {/* Controlled Runtime Capabilities Selector */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <h4 className="block text-[10px] font-mono text-zinc-400 uppercase">
              Runtime capabilities
            </h4>
            <span className="text-[10px] text-zinc-500">
              {activeCapabilityCount} {activeCapabilityCount === 1 ? 'capability' : 'capabilities'} active
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {CANONICAL_CAPABILITIES.map(cap => {
              const active = selectedSkills.includes(cap.id);
              const isDangerous = cap.risk === 'dangerous';
              const isMutating = cap.risk === 'mutating';

              let badgeColor = 'border-emerald-900/40 bg-emerald-950/20 text-emerald-300';
              if (isMutating) badgeColor = 'border-amber-900/40 bg-amber-950/20 text-amber-300';
              if (isDangerous) badgeColor = 'border-rose-900/40 bg-rose-950/20 text-rose-300';

              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => toggleCapability(cap)}
                  aria-pressed={active}
                  className={`focus-sovereign p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    active
                      ? `${badgeColor} border-current shadow-sm`
                      : 'border-zinc-800 bg-zinc-950/40 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  <span className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      {isDangerous ? (
                        <Terminal className="w-3.5 h-3.5 text-rose-400" />
                      ) : isMutating ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <FileText className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      {cap.label}
                    </span>
                    <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded ${
                      active ? 'bg-zinc-900/80 font-bold' : 'text-zinc-600'
                    }`}>
                      {cap.risk}
                    </span>
                  </span>
                  <span className="block text-[10px] text-zinc-500 leading-tight">{cap.description}</span>
                </button>
              );
            })}
          </div>
        </div>

        {(executable.length > 0 || missing.length > 0) && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-zinc-200">Assigned workflows</legend>
            {executable.map(workflow => {
              const matches = (id: string) => tryNormalizeId(id) === tryNormalizeId(workflow.id);
              return (
                <label key={workflow.id} className="flex items-center gap-3 min-h-10 text-sm text-zinc-300 cursor-pointer">
                  <input type="checkbox" className="accent-cyber-green size-4" checked={assigned.some(matches)}
                    onChange={e => setAssigned(e.target.checked ? [...assigned, workflow.id] : assigned.filter(id => !matches(id)))} />
                  {workflow.name || workflow.id}
                </label>
              );
            })}
            {missing.map(id => (
              <button key={id} type="button" className="button-secondary text-warning"
                onClick={() => setAssigned(assigned.filter(ref => ref !== id))}>
                Remove missing workflow “{id}”
              </button>
            ))}
          </fieldset>
        )}

        {/* MCP Tools Input */}
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <label htmlFor={`${fieldId}-mcpTools`} className="block text-[10px] font-mono text-zinc-400 uppercase">Declared MCP Tool IDs</label>
            <HelpTip
              label="Declared MCP Tool IDs"
              title="Scoped Connector Tool Grants"
              description="Comma-separated connector:tool grants this agent is permitted to invoke. Audited in the pre-export capability disclosure."
              example="crm:get_contact, accounting:get_invoice"
            />
          </div>
          <input
            type="text"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="focus-sovereign w-full min-w-0 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-base sm:text-xs text-zinc-200 font-mono focus:border-cyber-green outline-none"
            placeholder="crm:get_contact, accounting:get_invoice"
            id={`${fieldId}-mcpTools`}
            value={mcpTools}
            onChange={e => setMcpTools(e.target.value)}
          />
          <p className="text-[10px] text-zinc-600 mt-1.5">Forward-compatible declarations stored in agent profiles.</p>
        </div>

        <div className="flex items-start justify-between gap-3 p-4 rounded-lg border border-zinc-800 bg-zinc-950/50">
          <label className="flex items-start gap-3 cursor-pointer flex-1">
            <input
              type="checkbox"
              className="focus-sovereign mt-0.5 accent-cyber-green"
              checked={requiresOversight || dangerousSkillSelected}
              disabled={dangerousSkillSelected}
              onChange={e => setRequiresOversight(e.target.checked)}
            />
            <span>
              <span className="block text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-cyber-green" /> Require operator oversight
              </span>
              <span className="block text-[10px] text-zinc-500 mt-1">
                Swarm Architect forces this on when mutating, delete, or shell capabilities are active.
              </span>
            </span>
          </label>
          <HelpTip
            label="operator oversight"
            title="Human-in-the-Loop Gate (requires_oversight)"
            description="When enabled, AI-TadPole-OS pauses mutating or high-impact tool actions and requires explicit human approval before execution."
          />
        </div>

        {/* System Prompt Codeblock */}
        <div className="flex flex-col flex-1 min-h-[300px]">
          <div className="flex justify-between items-center mb-1.5">
            <label htmlFor={`${fieldId}-prompt`} className="block text-[10px] font-mono text-zinc-400 uppercase">System Prompt / Instructions</label>
            <span id={`${fieldId}-prompt-count`} className={`text-[9px] font-mono ${prompt.length > 800 ? 'text-rose-500 font-bold' : 'text-zinc-500'}`}>{prompt.length}/800</span>
          </div>
          <textarea
            className="focus-sovereign w-full flex-1 bg-zinc-950 border border-zinc-800 rounded-lg p-4 font-mono text-base sm:text-[11px] text-zinc-300 focus:border-cyber-green outline-none min-h-[320px] leading-relaxed resize-y custom-scrollbar"
            placeholder="Write your custom system instructions here..."
            id={`${fieldId}-prompt`}
            required
            aria-describedby={`${fieldId}-prompt-count`}
            aria-invalid={prompt.length > 800}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
          />
        </div>

      </div>

        <DialogFooter onCancel={onClose} canSave={canSave} />
      </form>
    </dialog>
  );
}
