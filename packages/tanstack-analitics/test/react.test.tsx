import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createAnalyticsScope,
  createFact,
  createModelRuntime,
  defineScopedStore,
  fromStore,
} from '../src';
import { createAmplitudeAdapter } from '../src/adapters/amplitude';
import {
  AnalyticsProvider,
  useFact,
  useScopedStore,
} from '../src/react';

const ctaClicked = createFact<{ placement: 'hero' | 'footer' }>(
  'promo/ctaClicked',
);
const sectorStore = defineScopedStore<{ sectorId: number }>(
  'uiSector',
  () => ({ sectorId: 1 }),
);

function PromoBanner() {
  const onCtaClick = useFact(ctaClicked);
  const [sectorId, store] = useScopedStore(sectorStore, (s) => s.sectorId);

  return (
    <div>
      <span data-testid="sector">{sectorId}</span>
      <button
        type="button"
        onClick={() => store.setState(() => ({ sectorId: sectorId + 1 }))}
      >
        Next sector
      </button>
      <button
        type="button"
        onClick={() => onCtaClick({ placement: 'hero' })}
      >
        Buy ticket
      </button>
    </div>
  );
}

describe('React bindings (AnalyticsProvider, useFact, useScopedStore)', () => {
  it('emits domain facts from UI components while reading scoped @tanstack/store state in analytics', () => {
    const trackSpy = vi.fn();
    const amplitude = createAmplitudeAdapter({
      client: { track: trackSpy },
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [amplitude],
    });

    const runtime = createModelRuntime(scope);
    runtime.track({
      fact: ctaClicked,
      domain: {
        sectorId: fromStore(sectorStore, (s) => s.sectorId),
      },
      create: ({ payload, domain }) => ({
        ...amplitude.track({
          eventName: 'cta_clicked',
          params: {
            placement: payload.placement,
            sector_id: domain.sectorId,
          },
        }),
      }),
    });

    render(
      <AnalyticsProvider scope={scope}>
        <PromoBanner />
      </AnalyticsProvider>,
    );

    expect(screen.getByTestId('sector').textContent).toBe('1');
    fireEvent.click(screen.getByText('Next sector'));
    expect(screen.getByTestId('sector').textContent).toBe('2');

    fireEvent.click(screen.getByText('Buy ticket'));

    expect(trackSpy).toHaveBeenCalledTimes(1);
    expect(trackSpy).toHaveBeenCalledWith('cta_clicked', {
      placement: 'hero',
      sector_id: 2,
    });
  });
});
