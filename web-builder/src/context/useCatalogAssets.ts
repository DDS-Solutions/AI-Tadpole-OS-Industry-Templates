import { useEffect, type Dispatch } from 'react';
import type { TemplateItem } from '../types';
import { INDUSTRY_MAP } from '../constants';
import { restoreDraftConnectors } from '../utils/draftStorage';
import type { Action, SwarmBuilderState } from './swarmBuilderStore';

interface UseCatalogAssetsParams {
  state: SwarmBuilderState;
  dispatch: Dispatch<Action>;
  setField: <K extends keyof SwarmBuilderState>(key: K, value: SwarmBuilderState[K]) => void;
}

export function useCatalogAssets({ state, dispatch, setField }: UseCatalogAssetsParams): { isCatalogLoading: boolean } {
  useEffect(() => {
    const controller = new AbortController();

    fetch('./registry.json', { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading template registry`);
        return res.json();
      })
      .then(data => {
        if (data && data.industries) {
          const registryIndustries = data.industries.map((name: string) => {
            const existing = INDUSTRY_MAP.find(i => i.name === name);
            return {
              name,
              path: existing?.path || name.toLowerCase().replace(/ & /g, '-').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
              keywords: existing?.keywords || name.toLowerCase().split(/\s+/),
            };
          });
          setField('dynamicIndustries', registryIndustries);
        }
        if (data && data.templates) {
          const registryTemplates = data.templates
            .filter((t: TemplateItem) => !t.internal)
            .map((t: TemplateItem) => ({
              id: t.id,
              name: t.name,
              description: t.description || '',
              industry: t.industry,
              path: t.path,
              tags: t.tags || [],
              company_size: t.company_size,
              maturity: t.maturity,
              internal: t.internal,
              content_sha256: t.content_sha256,
            }));
          setField('dynamicRegistry', registryTemplates);
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError') console.error('Error loading registry.json:', err);
      });

    fetch('./mcp_registry.json', { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error('Business connections could not be loaded. Please retry.');
        return res.json();
      })
      .then(data => {
        if (!data || !Array.isArray(data.connectors)) {
          throw new Error('The connections catalog is unavailable. Please retry.');
        }
        dispatch({
          type: 'UPDATE_MCP_CATALOG',
          updater: current => restoreDraftConnectors(data.connectors, current),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setField('connectorLoadError', 'Business connections could not be loaded. Your blueprint is preserved.');
        }
      });

    return () => {
      controller.abort();
    };
  }, [state.assetRetry, dispatch, setField]);

  const needsCatalog = state.isCatalogModalOpen || (state.hasSelectedMode && (
    (state.experienceMode === 'guided' && state.guidedStep >= 1) ||
      (state.experienceMode === 'advanced' && state.step <= 2)
  ));
  const isCatalogLoading = Boolean(needsCatalog && state.catalog.length === 0 && !state.catalogLoadError);

  useEffect(() => {
    if (!needsCatalog || state.catalog.length > 0 || state.catalogLoadError) return;
    const controller = new AbortController();

    fetch('./ai-tadpole-catalog.min.json', { signal: controller.signal })
      .then(res => (res.ok ? res : fetch('./ai-tadpole-catalog.json', { signal: controller.signal })))
      .then(res => {
        if (!res.ok) throw new Error('The specialist catalog could not be loaded. Please retry.');
        return res.json();
      })
      .then(data => {
        if (!Array.isArray(data) || data.length === 0) {
          throw new Error('The specialist catalog is empty. Please retry.');
        }
        setField('catalog', data);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setField('catalogLoadError', 'The specialist catalog could not be loaded. Your blueprint is preserved.');
        }
      });

    return () => {
      controller.abort();
    };
  }, [needsCatalog, state.catalog.length, state.catalogLoadError, state.assetRetry, setField]);

  return { isCatalogLoading };
}
