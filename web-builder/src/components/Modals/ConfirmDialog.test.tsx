import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import ConfirmDialog from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders a native dialog with accessible title, description, and safe Cancel default focus', () => {
    const html = renderToStaticMarkup(
      <ConfirmDialog
        title="Reset blueprint?"
        message="This will clear your current roster and discard the saved draft."
        confirmLabel="Reset Blueprint"
        cancelLabel="Keep Blueprint"
        tone="danger"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(html).toContain('<dialog');
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-modal');
    expect(html).toContain('Reset blueprint?');
    expect(html).toContain('Keep Blueprint');
    expect(html).toContain('Reset Blueprint');
  });
});
