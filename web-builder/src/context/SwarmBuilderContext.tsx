import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import type {
  Agent,
  CatalogAgent,
  CompanyInfo,
  ExperienceMode,
  MCPConnector,
  TemplateItem,
  WorkflowItem,
} from '../types';
import { INDUSTRY_CODES_MAP } from '../constants';
import { DEFAULT_MODEL_SLOTS } from '../constants/_generatedContract';
import { catalogAgentToRuntimeAgent, safeFileId } from '../utils/agentHelpers';
import { buildSwarmDisclosureSummary } from '../utils/disclosureSummary';
import { validateSwarm } from '../utils/validation';
import { clearDraft, loadDraft, restoreDraftConnectors, saveDraft } from '../utils/draftStorage';
import type { ConfirmDialogOptions } from '../components/Modals/ConfirmDialog';
import { useCatalogAssets } from './useCatalogAssets';
import {
  createInitialState,
  scrollToWorkspace,
  SwarmBuilderContext,
  swarmReducer,
  type StateUpdater,
  type SwarmBuilderContextValue,
  type SwarmBuilderState,
} from './swarmBuilderStore';

export function SwarmBuilderProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(swarmReducer, undefined, createInitialState);
  const swarmRequestController = useRef<AbortController | null>(null);
  const swarmRequestSequence = useRef(0);
  const confirmResolverRef = useRef<((confirmed: boolean) => void) | null>(null);
  const workspaceRef = useRef<HTMLElement>(null);

  useEffect(() => {
    return () => {
      confirmResolverRef.current?.(false);
      confirmResolverRef.current = null;
    };
  }, []);

  const requestConfirm = useCallback((options: ConfirmDialogOptions) => {
    confirmResolverRef.current?.(false);
    dispatch({ type: 'SET_FIELD', key: 'confirmRequest', value: options });
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  const resolveConfirm = useCallback((confirmed: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    dispatch({ type: 'SET_FIELD', key: 'confirmRequest', value: null });
    resolver?.(confirmed);
  }, []);

  useEffect(() => {
    if (!state.showTemplatesLibrary) return;
    return () => {
      swarmRequestController.current?.abort();
      swarmRequestSequence.current += 1;
    };
  }, [state.showTemplatesLibrary]);

  const setField = useCallback(<K extends keyof SwarmBuilderState>(key: K, value: SwarmBuilderState[K]) => {
    dispatch({ type: 'SET_FIELD', key, value });
  }, []);

  const notify = useCallback((message: string, tone: NonNullable<SwarmBuilderState['notice']>['tone'] = 'success') => {
    setField('notice', { message, tone });
  }, [setField]);

  useEffect(() => {
    if (state.notice?.tone !== 'success') return;
    const timer = setTimeout(() => setField('notice', null), 5000);
    return () => clearTimeout(timer);
  }, [state.notice, setField]);

  const setCompanyInfo = useCallback((updater: StateUpdater<CompanyInfo>) => {
    dispatch({ type: 'UPDATE_COMPANY_INFO', updater });
  }, []);

  const setAgents = useCallback((updater: StateUpdater<Agent[]>) => {
    dispatch({ type: 'UPDATE_AGENTS', updater });
  }, []);

  const setWorkflows = useCallback((updater: StateUpdater<WorkflowItem[]>) => {
    dispatch({ type: 'UPDATE_WORKFLOWS', updater });
  }, []);

  const setSelectedConnectors = useCallback((updater: StateUpdater<string[]>) => {
    dispatch({ type: 'UPDATE_SELECTED_CONNECTORS', updater });
  }, []);

  useEffect(() => {
    if (state.hasSelectedMode || state.showTemplatesLibrary) {
      workspaceRef.current?.focus({ preventScroll: true });
    }
  }, [state.hasSelectedMode, state.showTemplatesLibrary, state.experienceMode, state.step, state.guidedStep]);

  const { isCatalogLoading } = useCatalogAssets({ state, dispatch, setField });

  const validationIssues = useMemo(
    () => validateSwarm(state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog),
    [state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog],
  );

  useEffect(() => {
    if (state.hasSelectedMode && (state.companyInfo.name || state.agents.length > 0)) {
      saveDraft(
        state.experienceMode,
        state.companyInfo,
        state.agents,
        state.workflows,
        state.selectedConnectors,
        state.mcpCatalog,
      );
    }
  }, [state.hasSelectedMode, state.experienceMode, state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog]);

  const resetBlueprint = useCallback(() => {
    swarmRequestController.current?.abort();
    swarmRequestSequence.current += 1;
    clearDraft();
    dispatch({ type: 'RESET_BLUEPRINT' });
  }, []);

  const handleResumeDraft = useCallback(() => {
    const saved = state.savedDraftState;
    if (!saved) return;
    setField('experienceMode', saved.experienceMode || 'guided');
    setCompanyInfo(saved.companyInfo);
    setAgents(saved.agents);
    setWorkflows(saved.workflows || []);
    setSelectedConnectors(saved.selectedConnectors || []);
    dispatch({
      type: 'UPDATE_MCP_CATALOG',
      updater: current => restoreDraftConnectors(current, saved.connectorDefinitions),
    });
    setField('hasSelectedMode', true);
    setField('savedDraftState', null);
  }, [state.savedDraftState, setField, setCompanyInfo, setAgents, setWorkflows, setSelectedConnectors]);

  const handleDiscardDraft = useCallback(() => {
    resetBlueprint();
  }, [resetBlueprint]);

  const handleSelectMode = useCallback((mode: ExperienceMode) => {
    setField('experienceMode', mode);
    setField('hasSelectedMode', true);
    setField('showTemplatesLibrary', false);
  }, [setField]);

  const removeAgent = useCallback((id: string) => {
    setAgents(prev => prev.filter(a => a.id !== id));
  }, [setAgents]);

  const handleCreateCustomAgent = useCallback(() => {
    const id = 'custom-' + crypto.randomUUID().slice(0, 8);
    const newAgent: Agent = {
      id,
      name: 'Custom Specialist',
      role: 'Domain Specialist',
      department: 'Operations',
      status: 'idle',
      provider: DEFAULT_MODEL_SLOTS.primary.provider,
      model: DEFAULT_MODEL_SLOTS.primary.model_id,
      prompt: 'You serve as a custom domain specialist. Work strictly within approved context and factual records. Require human review and approval before final decisions.',
      description: 'Custom AI agent defined from scratch.',
      color: '#71717a',
      emoji: '🤖',
      vibe: 'Custom defined role.',
      skills: ['read_file'],
      workflows: [],
      mcpTools: [],
      requiresOversight: false,
      isCustom: true,
    };
    setField('editingAgent', newAgent);
    setField('isEditorModalOpen', true);
  }, [setField]);

  const handleAddCatalogAgent = useCallback((catalogAgent: CatalogAgent) => {
    const runtimeAgent = catalogAgentToRuntimeAgent(catalogAgent, {
      id: catalogAgent.id.replace(/[^a-zA-Z0-9-]/g, '-') + '-' + crypto.randomUUID().slice(0, 6),
      catalogId: catalogAgent.id,
    });
    setAgents(prev => [...prev, runtimeAgent]);
    setField('isCatalogModalOpen', false);
  }, [setAgents, setField]);

  const handleSaveAgent = useCallback((updatedAgent: Agent) => {
    setAgents(prev => prev.some(a => a.id === updatedAgent.id)
      ? prev.map(a => a.id === updatedAgent.id ? updatedAgent : a)
      : [...prev, updatedAgent]);
    setField('isEditorModalOpen', false);
    setField('editingAgent', null);
  }, [setAgents, setField]);

  const handleAddNewMcp = useCallback(() => {
    const newConnector: MCPConnector = {
      id: crypto.randomUUID(),
      name: '',
      description: '',
      category: 'Database',
      path: '',
      version: '1.0.0',
      isCustom: true,
    };
    setField('editingMcp', newConnector);
    setField('isMcpEditorModalOpen', true);
  }, [setField]);

  const handleSaveMcp = useCallback((updatedMcp: MCPConnector) => {
    dispatch({
      type: 'UPDATE_MCP_CATALOG',
      updater: prev => (prev.some(c => c.id === updatedMcp.id)
        ? prev.map(c => c.id === updatedMcp.id ? updatedMcp : c)
        : [...prev, updatedMcp]),
    });
    setField('isMcpEditorModalOpen', false);
    setField('editingMcp', null);
  }, [setField]);

  const handleDeleteMcp = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    dispatch({ type: 'UPDATE_MCP_CATALOG', updater: prev => prev.filter(c => c.id !== id) });
    setSelectedConnectors(prev => prev.filter(cId => cId !== id));
  }, [setSelectedConnectors]);

  const addWorkflow = useCallback(() => {
    const id = crypto.randomUUID().slice(0, 8);
    setWorkflows(prev => [...prev, {
      id,
      name: 'New Workflow SOP',
      description: '## Step 1: Execution\nExecute procedure in accordance with corporate policies.',
      isOkfPlaybook: false,
      resourceUri: '',
      topic: state.companyInfo.industry.toLowerCase() || 'general',
      conceptType: 'playbook',
      tags: state.companyInfo.industry.toLowerCase() || 'general',
    }]);
  }, [setWorkflows, state.companyInfo.industry]);

  const removeWorkflow = useCallback((id: string) => {
    setWorkflows(prev => prev.filter(w => w.id !== id));
  }, [setWorkflows]);

  const handleAiAssist = useCallback(async () => {
    if (isCatalogLoading || state.catalogLoadError) return;
    try {
      const { generateDefaultMission, generateGoalWorkflows, recommendTeam } = await import('../utils/catalogHelpers');
      const recommended = recommendTeam(
        state.companyInfo.goals || [],
        state.companyInfo.industry,
        state.companyInfo.size,
        state.catalog,
      );

      if (recommended.length > 0) {
        if (state.agents.length > 0) {
          const confirmed = await requestConfirm({
            title: 'Replace current team?',
            message: 'Your custom agent settings and tool grants will be replaced with recommended specialists. Your mission and playbooks will be kept.',
            confirmLabel: 'Replace Team',
            cancelLabel: 'Keep Current Team',
            tone: 'warning',
          });
          if (!confirmed) return;
        }
        const teamWorkflows = state.workflows.length > 0 ? state.workflows : generateGoalWorkflows(state.companyInfo.goals || []);
        const readToolIds = state.mcpCatalog
          .filter(connector => state.selectedConnectors.includes(connector.id))
          .flatMap(connector => (connector.tools || []).filter(tool => tool.risk === 'read').map(tool => tool.id));
        setWorkflows(teamWorkflows);
        setAgents(recommended.map(recommendation => ({
          ...recommendation.agent,
          workflows: teamWorkflows.filter(workflow => !workflow.isOkfPlaybook).map(workflow => workflow.id),
          mcpTools: [...new Set([...(recommendation.agent.mcpTools || []), ...readToolIds])],
        })));
        setCompanyInfo(prev => ({
          ...prev,
          mission: prev.mission.trim() || generateDefaultMission(prev.name, prev.industry, prev.goals || []),
        }));
        notify(`Suggested ${recommended.length} specialists. Review your team in Agents.`);
      } else {
        notify('No matching specialists found. Try another industry or add agents manually.', 'warning');
      }
    } catch (error) {
      notify(`Team suggestion failed: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }, [notify, isCatalogLoading, state.catalogLoadError, state.companyInfo, state.catalog, state.agents.length, state.workflows, state.mcpCatalog, state.selectedConnectors, requestConfirm, setWorkflows, setAgents, setCompanyInfo]);

  const handleImportArchive = useCallback(async (file: File) => {
    setField('notice', null);
    try {
      const { importSwarmArchive } = await import('../utils/archiveImport');
      const imported = await importSwarmArchive(file, state.mcpCatalog);
      const industryName = imported.companyInfo.industry || '';
      const matchedIndustry = state.dynamicIndustries.find(
        i => i.name.toLowerCase() === industryName.toLowerCase(),
      );
      const industryPath = matchedIndustry?.path
        || industryName.toLowerCase().replace(/ & /g, '-').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

      setCompanyInfo(prev => ({
        ...prev,
        name: imported.companyInfo.name || prev.name || 'Imported Swarm',
        description: imported.companyInfo.description || '',
        mission: imported.companyInfo.mission || '',
        industry: matchedIndustry?.name || industryName,
        industryPath,
        industryCode: INDUSTRY_CODES_MAP[matchedIndustry?.name || industryName]?.[0]?.code || '',
        size: imported.companyInfo.size || '25',
        goals: imported.companyInfo.goals || [],
      }));

      if (imported.importedConnectors.length > 0) {
        dispatch({
          type: 'UPDATE_MCP_CATALOG',
          updater: prev => {
            const incoming = new Set(imported.importedConnectors.map(c => c.id));
            return [...prev.filter(c => !incoming.has(c.id)), ...imported.importedConnectors];
          },
        });
      }

      setAgents(imported.agents);
      setField('selectedTemplateId', null);
      setWorkflows(imported.workflows);
      setSelectedConnectors(imported.selectedConnectors);
      setField('lastExportResult', null);
      const keepGuidedMode = state.hasSelectedMode && state.experienceMode === 'guided';
      setField('experienceMode', keepGuidedMode ? 'guided' : 'advanced');
      setField('hasSelectedMode', true);
      setField('showTemplatesLibrary', false);
      if (keepGuidedMode) {
        setField('guidedStep', 4);
      } else {
        setField('step', 5);
      }
      scrollToWorkspace();

      const integrityNote = imported.integrityStatus === 'verified'
        ? 'SHA-256 verified'
        : imported.integrityStatus === 'mismatch'
        ? 'Warning: digest mismatch'
        : 'Unsigned archive';
      const summary = `Imported "${imported.companyInfo.name || file.name}" (${imported.agents.length} agents, ${imported.workflows.length} workflows · ${integrityNote})`;
      if (imported.warnings.length) {
        notify(`${summary}. ${imported.warnings.join(' ')}`, 'warning');
      } else {
        notify(summary);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      notify(`Import failed: ${message}`, 'error');
    }
  }, [state.mcpCatalog, state.dynamicIndustries, state.hasSelectedMode, state.experienceMode, setField, setCompanyInfo, setAgents, setWorkflows, setSelectedConnectors, notify]);

  const handleExport = useCallback(async () => {
    setField('notice', null);
    const blockingIssues = validationIssues.filter(issue => issue.severity === 'error');
    if (blockingIssues.length > 0) {
      const firstIssue = blockingIssues[0];
      notify(
        `Export blocked. Resolve ${blockingIssues.length} validation ${blockingIssues.length === 1 ? 'error' : 'errors'} before export. ${firstIssue.message}`, 'error',
      );
      return;
    }
    setField('isExporting', true);
    try {
      const { exportSwarmZip } = await import('../utils/archiveExport');
      await exportSwarmZip(state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog);
      const fileName = `${safeFileId(state.companyInfo.name)}-swarm.zip`;
      const disclosure = buildSwarmDisclosureSummary(state.agents, state.selectedConnectors, state.mcpCatalog);
      setField('lastExportResult', {
        fileName,
        agentCount: state.agents.length,
        workflowCount: state.workflows.length,
        requiredEnvVars: disclosure.requiredEnvVars,
        hasBundledPythonSkills: disclosure.hasBundledPythonSkills,
      });
      notify(`Exported "${fileName}" — ready to import into AI-TadPole-OS.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      notify(`Export failed: ${message}`, 'error');
    } finally {
      setField('isExporting', false);
    }
  }, [setField, validationIssues, state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog, notify]);

  const fetchSwarmDetails = useCallback(async (templatePath: string, applyToBuilder = false) => {
    swarmRequestController.current?.abort();
    const controller = new AbortController();
    swarmRequestController.current = controller;
    const requestSequence = ++swarmRequestSequence.current;
    setField('isLoadingSwarmDetails', true);
    setField('loadedSwarmDetails', null);
    setField('swarmLoadError', null);
    try {
      const { fetchSwarmDetailsFromRepo } = await import('../utils/templateLoader');
      const details = await fetchSwarmDetailsFromRepo(templatePath, controller.signal, state.mcpCatalog);
      if (requestSequence !== swarmRequestSequence.current) return;
      setField('loadedSwarmDetails', details);
      if (applyToBuilder) {
        setAgents(details.roster);
        setWorkflows(details.workflows);
        setSelectedConnectors(details.selectedConnectors || []);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.error('Error fetching swarm details:', err);
      if (requestSequence === swarmRequestSequence.current) {
        setField('swarmLoadError', err instanceof Error ? err.message : 'Failed to fetch template blueprint from repository.');
        setField('loadedSwarmDetails', null);
      }
    } finally {
      if (requestSequence === swarmRequestSequence.current) {
        setField('isLoadingSwarmDetails', false);
      }
    }
  }, [setField, state.mcpCatalog, setAgents, setWorkflows, setSelectedConnectors]);

  const handleTemplateClick = useCallback((template: TemplateItem) => {
    setField('selectedTemplate', template);
    void fetchSwarmDetails(template.path);
  }, [setField, fetchSwarmDetails]);

  const handleUpdateSelectedTemplate = useCallback(<K extends keyof TemplateItem>(key: K, value: TemplateItem[K]) => {
    if (!state.selectedTemplate) return;
    setField('selectedTemplate', { ...state.selectedTemplate, [key]: value });
  }, [state.selectedTemplate, setField]);

  const handleLoadSwarmIntoBuilder = useCallback((jumpToReview = false) => {
    if (!state.selectedTemplate || !state.loadedSwarmDetails?.roster || state.loadedSwarmDetails.roster.length === 0) {
      return;
    }
    const match = state.dynamicIndustries.find(i => i.name === state.selectedTemplate?.industry);
    const cleanDescription = (state.selectedTemplate.description || '').trim();
    const loadedRoster = state.loadedSwarmDetails.roster;
    const loadedWorkflows = state.loadedSwarmDetails.workflows || [];
    const loadedConnectors = state.loadedSwarmDetails.selectedConnectors || [];

    setCompanyInfo({
      name: state.selectedTemplate.name,
      description: cleanDescription,
      mission: cleanDescription || `Coordinate ${state.selectedTemplate.name} operations with explicit human oversight.`,
      industry: state.selectedTemplate.industry,
      industryPath: match?.path || state.selectedTemplate.path.split('/')[0] || '',
      industryCode: INDUSTRY_CODES_MAP[state.selectedTemplate.industry]?.[0]?.code || '',
      size: (state.selectedTemplate.company_size || 25).toString(),
      goals: state.selectedTemplate.tags || [],
    });
    setField('selectedTemplateId', state.selectedTemplate.id);
    setAgents(loadedRoster);
    setWorkflows(loadedWorkflows);
    setSelectedConnectors(loadedConnectors);
    setField('lastExportResult', null);
    setField('hasSelectedMode', true);
    setField('showTemplatesLibrary', false);
    setField('step', jumpToReview ? 5 : 1);
    setField('guidedStep', jumpToReview ? 4 : 1);
    scrollToWorkspace();
    notify(
      `Loaded "${state.selectedTemplate.name}" (${loadedRoster.length} agents, ${loadedWorkflows.length} playbooks, ${loadedConnectors.length} connectors)`,
    );
  }, [state.selectedTemplate, state.loadedSwarmDetails, state.dynamicIndustries, setCompanyInfo, setAgents, setWorkflows, setSelectedConnectors, setField, notify]);

  const handleManualSaveDraft = useCallback(() => {
    const saved = saveDraft(
      state.experienceMode,
      state.companyInfo,
      state.agents,
      state.workflows,
      state.selectedConnectors,
      state.mcpCatalog,
    );
    notify(
      saved ? 'Draft saved locally!' : 'Draft could not be saved. Browser storage may be unavailable or full.',
      saved ? 'success' : 'error',
    );
    return saved;
  }, [state.experienceMode, state.companyInfo, state.agents, state.workflows, state.selectedConnectors, state.mcpCatalog, notify]);

  const handleStartOver = useCallback(() => {
    void requestConfirm({
      title: 'Reset this blueprint?',
      message: 'This clears your current agents, workflows, and connector selections and discards the locally saved draft.',
      confirmLabel: 'Reset Blueprint',
      cancelLabel: 'Keep Blueprint',
      tone: 'danger',
    }).then(confirmed => {
      if (confirmed) resetBlueprint();
    });
  }, [requestConfirm, resetBlueprint]);

  const goHome = useCallback(() => {
    setField('savedDraftState', loadDraft());
    setField('hasSelectedMode', false);
    setField('showTemplatesLibrary', false);
  }, [setField]);

  const filteredTemplates = useMemo(() => {
    const q = state.searchTerm.toLowerCase();
    return state.dynamicRegistry.filter(t =>
      t.name.toLowerCase().includes(q)
      || t.industry.toLowerCase().includes(q)
      || t.tags.some(tag => tag.toLowerCase().includes(q)),
    );
  }, [state.dynamicRegistry, state.searchTerm]);

  const value: SwarmBuilderContextValue = useMemo(() => ({
    ...state,
    workspaceRef,
    isCatalogLoading,
    validationIssues,
    filteredTemplates,
    setField,
    setCompanyInfo,
    setAgents,
    setWorkflows,
    setSelectedConnectors,
    handleResumeDraft,
    handleDiscardDraft,
    handleSelectMode,
    removeAgent,
    handleCreateCustomAgent,
    handleAddCatalogAgent,
    handleSaveAgent,
    handleAddNewMcp,
    handleSaveMcp,
    handleDeleteMcp,
    addWorkflow,
    removeWorkflow,
    handleAiAssist,
    handleExport,
    handleImportArchive,
    requestConfirm,
    resolveConfirm,
    fetchSwarmDetails,
    handleTemplateClick,
    handleUpdateSelectedTemplate,
    handleLoadSwarmIntoBuilder,
    handleManualSaveDraft,
    handleStartOver,
    goHome,
  }), [
    state,
    isCatalogLoading,
    validationIssues,
    filteredTemplates,
    setField,
    setCompanyInfo,
    setAgents,
    setWorkflows,
    setSelectedConnectors,
    handleResumeDraft,
    handleDiscardDraft,
    handleSelectMode,
    removeAgent,
    handleCreateCustomAgent,
    handleAddCatalogAgent,
    handleSaveAgent,
    handleAddNewMcp,
    handleSaveMcp,
    handleDeleteMcp,
    addWorkflow,
    removeWorkflow,
    handleAiAssist,
    handleExport,
    handleImportArchive,
    requestConfirm,
    resolveConfirm,
    fetchSwarmDetails,
    handleTemplateClick,
    handleUpdateSelectedTemplate,
    handleLoadSwarmIntoBuilder,
    handleManualSaveDraft,
    handleStartOver,
    goHome,
  ]);

  return <SwarmBuilderContext.Provider value={value}>{children}</SwarmBuilderContext.Provider>;
}
