import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Agent } from '../types';
import SwarmTopology from './SwarmTopology';

const lead: Agent = {
  id: 'ops-lead',
  name: 'Ops Lead',
  role: 'Coordinator',
  model: 'gemma4:31b',
  prompt: 'Coordinate daily ops.',
  skills: ['read_file'],
  supervisor: null,
  priority: 'critical',
  requiresOversight: false,
};

const specialist: Agent = {
  id: 'billing-agent',
  name: 'Billing Specialist',
  role: 'Finance',
  model: 'gemma4:31b',
  prompt: 'Prepare invoices.',
  skills: ['read_file', 'write_file'],
  supervisor: 'ops-lead',
  priority: 'normal',
  requiresOversight: true,
};

describe('SwarmTopology', () => {
  it('renders a multi-tier supervisor DAG with reporting lines and oversight markers', () => {
    const html = renderToStaticMarkup(
      <SwarmTopology
        agents={[lead, specialist]}
        workflows={[{ id: 'invoicing', name: 'Invoicing', description: '## Step 1\nDraft invoice.' }]}
        selectedConnectors={[]}
        mcpCatalog={[]}
      />,
    );

    expect(html).toContain('Supervisor DAG (2 tiers)');
    expect(html).toContain('Ops Lead');
    expect(html).toContain('Billing Specialist');
    expect(html).toContain('reports to');
    expect(html).toContain('Oversight');
  });

  it('detects flat peer swarms when all agents have explicit null supervisors', () => {
    const html = renderToStaticMarkup(
      <SwarmTopology
        agents={[lead, { ...specialist, supervisor: null }]}
        workflows={[]}
        selectedConnectors={[]}
        mcpCatalog={[]}
      />,
    );

    expect(html).toContain('Flat Peer Swarm');
  });

  it('flags supervisor hierarchy cycles clearly', () => {
    const html = renderToStaticMarkup(
      <SwarmTopology
        agents={[
          { ...lead, supervisor: 'billing-agent' },
          { ...specialist, supervisor: 'ops-lead' },
        ]}
        workflows={[]}
        selectedConnectors={[]}
        mcpCatalog={[]}
      />,
    );

    expect(html).toContain('Hierarchy Error');
    expect(html).toContain('Cycle detected');
  });
});
