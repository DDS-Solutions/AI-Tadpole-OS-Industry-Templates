import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import HelpTip from './HelpTip';

describe('HelpTip', () => {
  it('renders an accessible popover toggletip with linked popovertarget and role="tooltip"', () => {
    const html = renderToStaticMarkup(
      <HelpTip
        label="Supervisor"
        title="Execution DAG Coordinator"
        description="Assigns a lead agent that delegates tasks to this specialist."
        example="supervisor: incident-commander"
      />,
    );

    expect(html).toContain('aria-label="More about Supervisor"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('popover="auto"');
    expect(html).toContain('role="tooltip"');
    expect(html).toContain('Execution DAG Coordinator');
    expect(html).toContain('supervisor: incident-commander');

    const targetMatch = html.match(/popovertarget="([^"]+)"/i);
    const idMatch = html.match(/id="([^"]+)"/);
    expect(targetMatch?.[1]).toBeTruthy();
    expect(idMatch?.[1]).toBe(targetMatch?.[1]);
  });
});
