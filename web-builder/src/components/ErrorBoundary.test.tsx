import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ErrorBoundary from './ErrorBoundary';

describe('ErrorBoundary', () => {
  it('renders children when no error has occurred', () => {
    const html = renderToStaticMarkup(
      <ErrorBoundary>
        <p>Healthy workspace</p>
      </ErrorBoundary>,
    );
    expect(html).toContain('Healthy workspace');
  });

  it('derives error state for recovery rendering', () => {
    const derived = ErrorBoundary.getDerivedStateFromError(new Error('Chunk load failed'));
    expect(derived.error?.message).toBe('Chunk load failed');
  });
});
