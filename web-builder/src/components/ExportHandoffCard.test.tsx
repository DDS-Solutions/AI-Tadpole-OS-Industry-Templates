import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ExportHandoffCard from './ExportHandoffCard';

describe('ExportHandoffCard', () => {
  it('renders AI-TadPole-OS Template Store import steps, env vars, and bundled Python note', () => {
    const html = renderToStaticMarkup(
      <ExportHandoffCard
        summary={{
          fileName: 'acme-ops-swarm.zip',
          agentCount: 3,
          workflowCount: 2,
          requiredEnvVars: ['CRM_API_KEY', 'SLACK_BOT_TOKEN'],
          hasBundledPythonSkills: true,
        }}
        onDismiss={() => {}}
      />,
    );

    expect(html).toContain('acme-ops-swarm.zip');
    expect(html).toContain('Template Store');
    expect(html).toContain('Downloaded Swarms');
    expect(html).toContain('MCP Secrets Wizard');
    expect(html).toContain('CRM_API_KEY, SLACK_BOT_TOKEN');
    expect(html).toContain('skills/*-server.py');
    expect(html).toContain('execution/');
  });
});
