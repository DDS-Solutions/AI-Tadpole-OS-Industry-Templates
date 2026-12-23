import { lazy, Suspense, useEffect, useRef } from 'react';
import {
  Upload,
  Sparkles,
  Terminal,
  Layers,
  CheckCircle2,
  AlertTriangle,
  X,
  AlertCircle,
  RotateCcw,
  BookOpen,
  FileText,
} from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary';
import ModeSelector from './components/ModeSelector';
import ConfirmDialog from './components/Modals/ConfirmDialog';
import { SwarmBuilderProvider } from './context/SwarmBuilderContext';
import {
  DEPARTMENTS,
  scrollToWorkspace,
  useSwarmBuilder,
} from './context/swarmBuilderStore';

function GithubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fillRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
        clipRule="evenodd"
      />
    </svg>
  );
}

const GuidedWizard = lazy(() => import('./components/Guided/GuidedWizard'));
const TemplateLibrary = lazy(() => import('./components/TemplateLibrary'));
const Step1_CompanyMission = lazy(() => import('./components/Steps/Step1_CompanyMission'));
const Step2_Roster = lazy(() => import('./components/Steps/Step2_Roster'));
const Step3_Playbooks = lazy(() => import('./components/Steps/Step3_Playbooks'));
const Step4_Connectors = lazy(() => import('./components/Steps/Step4_Connectors'));
const Step5_Forge = lazy(() => import('./components/Steps/Step5_Forge'));
const CatalogDrawer = lazy(() => import('./components/Modals/CatalogDrawer'));
const AgentEditor = lazy(() => import('./components/Modals/AgentEditor'));
const McpEditor = lazy(() => import('./components/Modals/McpEditor'));

function SwarmBuilderShell() {
  const {
    experienceMode,
    hasSelectedMode,
    showTemplatesLibrary,
    savedDraftState,
    step,
    guidedStep,
    catalogLoadError,
    connectorLoadError,
    searchTerm,
    companyInfo,
    isCustomIndustry,
    customIndustryName,
    customIndustryPath,
    showCustomCodeInput,
    selectedTemplateId,
    selectedTemplate,
    isLoadingSwarmDetails,
    loadedSwarmDetails,
    swarmLoadError,
    mcpCatalog,
    selectedConnectors,
    isMcpEditorModalOpen,
    editingMcp,
    catalog,
    isCatalogModalOpen,
    isEditorModalOpen,
    editingAgent,
    agents,
    workflows,
    dynamicIndustries,
    dynamicRegistry,
    isExporting,
    lastExportResult,
    notice,
    confirmRequest,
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
  } = useSwarmBuilder();
  const workspaceImportInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showTemplatesLibrary) {
      document.title = 'Industry Template Library | Swarm Architect';
    } else if (!hasSelectedMode) {
      document.title = 'AI-Tadpole-OS Swarm Architect | Industry Templates';
    } else if (experienceMode === 'guided') {
      document.title = `Guided Setup (Step ${guidedStep} of 4) | Swarm Architect`;
    } else {
      document.title = `Advanced Setup (Phase ${step} of 5) | Swarm Architect`;
    }
  }, [hasSelectedMode, showTemplatesLibrary, experienceMode, guidedStep, step]);

  const feedback = notice && (
    <div
      role={notice.tone === 'success' ? 'status' : 'alert'}
      data-tone={notice.tone}
      className={`fixed z-50 left-4 right-4 bottom-4 sm:left-auto sm:max-w-md flex items-start gap-3 rounded-xl border p-3 shadow-2xl bg-zinc-900 text-sm ${
        notice.tone === 'error' ? 'border-red-500/50 text-red-200'
          : notice.tone === 'warning' ? 'border-amber-500/50 text-amber-200'
          : 'border-cyber-green/40 text-zinc-100'
      }`}
    >
      {notice.tone === 'success' ? <CheckCircle2 aria-hidden="true" className="size-5 mt-1 text-cyber-green shrink-0" />
        : notice.tone === 'warning' ? <AlertTriangle aria-hidden="true" className="size-5 mt-1 shrink-0" />
        : <AlertCircle aria-hidden="true" className="size-5 mt-1 shrink-0" />}
      <div className="min-w-0 max-h-[35dvh] overflow-y-auto py-1 wrap-anywhere">
        {notice.tone === 'warning' && <strong>Review needed. </strong>}
        {notice.message}
      </div>
      <button type="button" aria-label="Dismiss notification" className="focus-sovereign shrink-0 p-2 rounded-lg hover:bg-white/10"
        onClick={() => setField('notice', null)}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );

  if (!hasSelectedMode && !showTemplatesLibrary) {
    return (
      <div className="min-h-screen">
        {feedback}
        <ModeSelector
          templateCount={dynamicRegistry.length || 100}
          onSelectMode={handleSelectMode}
          onBrowseTemplates={() => setField('showTemplatesLibrary', true)}
          onImportArchive={(file) => { void handleImportArchive(file); }}
          savedDraft={savedDraftState}
          onResumeDraft={handleResumeDraft}
          onDiscardDraft={handleDiscardDraft}
        />
      </div>
    );
  }

  return (
    <div className="workspace-shell min-h-screen flex flex-col items-center animate-fadeIn">
      <a href="#workspace-content" className="skip-link">Skip to workspace</a>
      {feedback}

      <header className="workspace-header w-full flex flex-col lg:flex-row justify-between lg:items-center">
        <button
          type="button"
          onClick={goHome}
          aria-label="Swarm Architect home"
          data-tooltip="Return to mode selector home view"
          className="focus-sovereign tooltip-bottom brand-lockup text-left rounded-lg cursor-pointer"
        >
          <span className="brand-mark" aria-hidden="true">
            <Layers className="w-5 h-5" />
          </span>
          <span>
            <h1 className="flex items-center gap-2">
              <strong className="text-white">SWARM<span className="text-cyber-green">.</span></strong>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 border border-white/[0.08] text-cyber-green font-semibold tracking-normal">v1.0</span>
            </h1>
            <span className="brand-subtitle">ARCHITECT / AI-TADPOLE-OS</span>
          </span>
        </button>

        <div className="workspace-toolbar">
          <div className="mode-switch p-1 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center gap-1">
            <button
              type="button"
              aria-label="Guided Setup"
              onClick={() => handleSelectMode('guided')}
              aria-pressed={experienceMode === 'guided'}
              data-tooltip="4-step plain-language wizard tailored to your business goals"
              className={`focus-sovereign tooltip-bottom px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                experienceMode === 'guided'
                  ? 'bg-cyber-green text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Guided Setup
            </button>
            <button
              type="button"
              aria-label="Advanced Setup"
              onClick={() => handleSelectMode('advanced')}
              aria-pressed={experienceMode === 'advanced'}
              data-tooltip="5-phase direct editor for agent prompts, playbooks, and MCP servers"
              className={`focus-sovereign tooltip-bottom px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                experienceMode === 'advanced'
                  ? 'bg-zinc-800 text-white border border-zinc-700 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Advanced Setup
            </button>
          </div>

          <input
            ref={workspaceImportInputRef}
            type="file"
            accept=".zip,.tadpole,.json"
            aria-label="Import swarm archive"
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) void handleImportArchive(file);
              event.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => workspaceImportInputRef.current?.click()}
            aria-label="Import swarm archive"
            data-tooltip="Import an exported .zip, .tadpole, or swarm.json blueprint to inspect or edit"
            className="focus-sovereign tooltip-bottom-end p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setField('showTemplatesLibrary', !showTemplatesLibrary)}
            aria-label={showTemplatesLibrary ? 'Return to setup' : 'Browse industry templates'}
            aria-pressed={showTemplatesLibrary}
            data-tooltip={showTemplatesLibrary ? 'Return to active workspace setup' : `Browse ${dynamicRegistry.length} pre-built industry templates`}
            className="focus-sovereign tooltip-bottom-end p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4" />
          </button>

          <a
            href="https://github.com/DDS-Solutions/AI-Tadpole-OS-Industry-Templates"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub Repository"
            data-tooltip="View open-source templates and contracts on GitHub"
            className="focus-sovereign tooltip-bottom-end p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-white transition-colors"
          >
            <GithubIcon className="w-4 h-4" />
          </a>
        </div>
      </header>

      {(catalogLoadError || connectorLoadError) && (
        <div role="alert" className="w-full mb-6 p-4 rounded-xl border border-amber-500/25 bg-amber-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div className="flex items-start gap-2 text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              {catalogLoadError && <p>{catalogLoadError}</p>}
              {connectorLoadError && <p>{connectorLoadError}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setField('catalogLoadError', null);
              setField('connectorLoadError', null);
              setField('assetRetry', Date.now());
            }}
            className="button-secondary shrink-0"
          >
            <RotateCcw className="w-4 h-4" /> Retry loading
          </button>
        </div>
      )}

      <main ref={workspaceRef} tabIndex={-1} id="workspace-content" className="workspace-content w-full">
        <ErrorBoundary resetKey={`${experienceMode}-${step}-${guidedStep}-${String(showTemplatesLibrary)}`}>
          <Suspense fallback={<div className="w-full py-16 text-center text-zinc-500 font-mono text-xs motion-safe:animate-pulse">Loading experience...</div>}>
          {experienceMode === 'guided' && !showTemplatesLibrary ? (
            <GuidedWizard
              companyInfo={companyInfo}
              setCompanyInfo={setCompanyInfo}
              agents={agents}
              setAgents={setAgents}
              workflows={workflows}
              setWorkflows={setWorkflows}
              dynamicIndustries={dynamicIndustries}
              mcpCatalog={mcpCatalog}
              selectedConnectors={selectedConnectors}
              setSelectedConnectors={setSelectedConnectors}
              catalog={catalog}
              isCatalogLoading={isCatalogLoading}
              catalogLoadError={catalogLoadError}
              currentStep={guidedStep}
              onStepChange={nextStep => { setField('guidedStep', nextStep); scrollToWorkspace(); }}
              onOpenCatalogModal={() => setField('isCatalogModalOpen', true)}
              onEditAgent={agent => { setField('editingAgent', agent); setField('isEditorModalOpen', true); }}
              validationIssues={validationIssues}
              isExporting={isExporting}
              lastExportResult={lastExportResult}
              onDismissExportResult={() => setField('lastExportResult', null)}
              onExport={handleExport}
              onSaveDraft={handleManualSaveDraft}
              onSwitchToAdvanced={() => setField('experienceMode', 'advanced')}
              onStartOver={handleStartOver}
              onConfirmAction={requestConfirm}
            />
          ) : experienceMode === 'advanced' && !showTemplatesLibrary ? (
            <div className="w-full space-y-6">
              <nav aria-label="Advanced setup progress" className="builder-progress advanced-progress mb-4">
                {[
                  { id: 1, label: 'Identity', short: 'Info' },
                  { id: 2, label: 'Agents', short: 'Agents' },
                  { id: 3, label: 'Workflows', short: 'Flows' },
                  { id: 4, label: 'Connections', short: 'Tools' },
                  { id: 5, label: 'Validate & Export', short: 'Export' },
                ].map(s => (
                  <button
                    type="button"
                    key={s.id}
                    aria-label={s.label}
                    onClick={() => setField('step', s.id)}
                    aria-current={s.id === step ? 'step' : undefined}
                    className="flex flex-col items-center gap-1.5 cursor-pointer group"
                  >
                    <span className={`font-mono transition-colors ${s.id === step ? 'text-cyber-green font-bold' : 'text-zinc-400 group-hover:text-zinc-200'}`}>
                      <span className="hidden md:inline">{s.label}</span>
                      <span className="md:hidden">{s.short}</span>
                    </span>
                    <div
                      className={`w-full max-w-16 h-1 rounded-full transition-colors ${s.id <= step ? 'bg-cyber-green shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-zinc-800'}`}
                    />
                  </button>
                ))}
              </nav>

              {(isLoadingSwarmDetails || swarmLoadError) && (
                <div role={swarmLoadError ? 'alert' : 'status'} className={`p-4 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${swarmLoadError ? 'border-red-500/30 text-red-200 bg-red-500/5' : 'border-zinc-700 text-zinc-300 bg-zinc-900/50'}`}>
                  <span>{isLoadingSwarmDetails ? 'Loading the selected template. Your current team stays in place until it is ready.' : `Template could not be loaded: ${swarmLoadError}`}</span>
                  {swarmLoadError && selectedTemplateId && (
                    <button
                      type="button"
                      onClick={() => {
                        const template = dynamicRegistry.find(item => item.id === selectedTemplateId);
                        if (template) void fetchSwarmDetails(template.path, true);
                      }}
                      className="button-secondary shrink-0"
                    >
                      Retry template
                    </button>
                  )}
                </div>
              )}

              {step === 1 && (
                <Step1_CompanyMission
                    companyInfo={companyInfo}
                    setCompanyInfo={setCompanyInfo}
                    dynamicIndustries={dynamicIndustries}
                    dynamicRegistry={dynamicRegistry}
                    selectedTemplateId={selectedTemplateId}
                    setSelectedTemplateId={val => setField('selectedTemplateId', val)}
                    isCustomIndustry={isCustomIndustry}
                    setIsCustomIndustry={val => setField('isCustomIndustry', val)}
                    customIndustryName={customIndustryName}
                    setCustomIndustryName={val => setField('customIndustryName', val)}
                    customIndustryPath={customIndustryPath}
                    setCustomIndustryPath={val => setField('customIndustryPath', val)}
                    showCustomCodeInput={showCustomCodeInput}
                    setShowCustomCodeInput={val => setField('showCustomCodeInput', val)}
                    isCatalogLoading={isCatalogLoading}
                    catalogLoadError={catalogLoadError}
                    onAiAssist={() => { void handleAiAssist(); }}
                    onLoadSwarmDetails={(path) => { void fetchSwarmDetails(path, true); }}
                    onNext={() => { setField('step', 2); scrollToWorkspace(); }}
                  />
                )}

                {step === 2 && (
                  <Step2_Roster
                    agents={agents}
                    onRemoveAgent={removeAgent}
                    onEditAgent={(agent) => { setField('editingAgent', agent); setField('isEditorModalOpen', true); }}
                    onOpenCatalog={() => setField('isCatalogModalOpen', true)}
                    onCreateCustomAgent={handleCreateCustomAgent}
                    onPrevious={() => { setField('step', 1); scrollToWorkspace(); }}
                    onNext={() => { setField('step', 3); scrollToWorkspace(); }}
                  />
                )}

                {step === 3 && (
                  <Step3_Playbooks
                    workflows={workflows}
                    setWorkflows={setWorkflows}
                    companyInfo={companyInfo}
                    onAddWorkflow={addWorkflow}
                    onRemoveWorkflow={removeWorkflow}
                    onPrevious={() => { setField('step', 2); scrollToWorkspace(); }}
                    onNext={() => { setField('step', 4); scrollToWorkspace(); }}
                  />
                )}

                {step === 4 && (
                  <Step4_Connectors
                    mcpCatalog={mcpCatalog}
                    selectedConnectors={selectedConnectors}
                    setSelectedConnectors={setSelectedConnectors}
                    onAddNewMcp={handleAddNewMcp}
                    onEditMcp={(connector) => { setField('editingMcp', connector); setField('isMcpEditorModalOpen', true); }}
                    onDeleteMcp={handleDeleteMcp}
                    onPrevious={() => { setField('step', 3); scrollToWorkspace(); }}
                    onNext={() => { setField('step', 5); scrollToWorkspace(); }}
                  />
                )}

                {step === 5 && (
                  <Step5_Forge
                    companyInfo={companyInfo}
                    agents={agents}
                    workflows={workflows}
                    selectedConnectors={selectedConnectors}
                    mcpCatalog={mcpCatalog}
                    validationIssues={validationIssues}
                    isExporting={isExporting}
                    lastExportResult={lastExportResult}
                    onDismissExportResult={() => setField('lastExportResult', null)}
                    onExport={() => { void handleExport(); }}
                    onPrevious={() => { setField('step', 4); scrollToWorkspace(); }}
                    onReset={handleStartOver}
                  />
                )}
            </div>
          ) : showTemplatesLibrary ? (
            <TemplateLibrary
              totalTemplateCount={dynamicRegistry.length}
              filteredTemplates={filteredTemplates}
              searchTerm={searchTerm}
              onSearchChange={value => setField('searchTerm', value)}
              selectedTemplateId={selectedTemplate?.id ?? null}
              selectedTemplate={selectedTemplate}
              isLoadingSwarmDetails={isLoadingSwarmDetails}
              loadedSwarmDetails={loadedSwarmDetails}
              swarmLoadError={swarmLoadError}
              onSelectTemplate={handleTemplateClick}
              onUpdateSelectedTemplate={handleUpdateSelectedTemplate}
              onRetryFetch={path => { void fetchSwarmDetails(path); }}
              onLoadTemplate={handleLoadSwarmIntoBuilder}
              onClose={() => setField('showTemplatesLibrary', false)}
            />
          ) : null}
          </Suspense>
        </ErrorBoundary>
      </main>

      <ErrorBoundary resetKey={`${String(isCatalogModalOpen)}-${String(isEditorModalOpen)}-${String(isMcpEditorModalOpen)}`}>
        <Suspense fallback={null}>
          {isCatalogModalOpen && (
            <CatalogDrawer
              isOpen={isCatalogModalOpen}
              onClose={() => setField('isCatalogModalOpen', false)}
              catalog={catalog}
              isCatalogLoading={isCatalogLoading}
              onAddCatalogAgent={handleAddCatalogAgent}
              departments={DEPARTMENTS}
            />
          )}

          {isEditorModalOpen && editingAgent && (
            <AgentEditor
              agent={editingAgent}
              rosterAgents={agents}
              workflows={workflows}
              onClose={() => {
                setField('isEditorModalOpen', false);
                setField('editingAgent', null);
              }}
              onSave={handleSaveAgent}
            />
          )}

          {isMcpEditorModalOpen && editingMcp && (
            <McpEditor
              connector={editingMcp}
              onClose={() => {
                setField('isMcpEditorModalOpen', false);
                setField('editingMcp', null);
              }}
              onSave={handleSaveMcp}
            />
          )}

          {confirmRequest && (
            <ConfirmDialog
              {...confirmRequest}
              onConfirm={() => resolveConfirm(true)}
              onCancel={() => resolveConfirm(false)}
            />
          )}
        </Suspense>
      </ErrorBoundary>

      <footer className="mt-16 pt-8 border-t border-zinc-900 text-zinc-500 text-xs text-center flex flex-col items-center gap-3">
        <div className="flex flex-wrap justify-center items-center gap-4 text-xs">
          <a
            href="https://github.com/DDS-Solutions/AI-Tadpole-OS-Industry-Templates"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-cyber-green transition-colors flex items-center gap-1"
          >
            <GithubIcon className="w-3.5 h-3.5" /> Repository
          </a>
          <span className="text-zinc-700">•</span>
          <a
            href="https://github.com/DDS-Solutions/AI-Tadpole-OS-Industry-Templates/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-cyber-green transition-colors flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" /> Apache 2.0 License
          </a>
          <span className="text-zinc-700">•</span>
          <a
            href="https://github.com/DDS-Solutions/AI-Tadpole-OS-Industry-Templates/blob/main/TEMPLATE_SPEC.md"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-cyber-green transition-colors flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5" /> Specifications & Contract
          </a>
        </div>
        <div className="text-[10px] font-mono text-zinc-600 tracking-widest uppercase">
          AI-Tadpole-OS Swarm Architect • {dynamicRegistry.length || 100} Contract-Validated Industry Templates • {catalog.length || 399} Persona Catalog
        </div>
        <button
          type="button"
          onClick={handleStartOver}
          className="text-zinc-600 hover:text-red-400 transition-colors flex items-center gap-1 cursor-pointer font-sans normal-case text-xs mt-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset Session
        </button>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <SwarmBuilderProvider>
      <SwarmBuilderShell />
    </SwarmBuilderProvider>
  );
}
