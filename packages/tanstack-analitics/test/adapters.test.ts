import { describe, expect, it, vi } from 'vitest';
import { createAnalyticsScope } from '../src';
import { createAmplitudeAdapter } from '../src/adapters/amplitude';
import { createConsoleAdapter } from '../src/adapters/console';
import { createGoogleAdapter } from '../src/adapters/google';
import { createMixpanelAdapter } from '../src/adapters/mixpanel';
import { createPostHogAdapter } from '../src/adapters/posthog';
import { createWebhookAdapter } from '../src/adapters/webhook';
import { createYandexAdapter } from '../src/adapters/yandex';

describe('Built-in declarative method adapters (.track, .identify, .ecommerce, etc.)', () => {
  it('Amplitude: supports lazy loadClient with .track(), .identify(), .group(), and .revenue()', async () => {
    const track = vi.fn();
    const setUserId = vi.fn();
    const identify = vi.fn();
    const setGroup = vi.fn();
    const revenue = vi.fn();
    const loadClient = vi.fn(async () => ({
      track,
      setUserId,
      identify,
      setGroup,
      revenue,
    }));

    const amplitude = createAmplitudeAdapter<{
      seat_selected: { seat_id: string };
    }>({
      loadClient,
    });

    // Pure spread declarations do NOT trigger loadClient!
    const evTrack = {
      key: ['seat_selected', 'v1', 'A-12'],
      ...amplitude.track({
        eventName: 'seat_selected',
        params: { seat_id: 'A-12' },
      }),
    };
    const evIdentify = {
      key: ['user_identified', 'launch1', 'u-99'],
      ...amplitude.identify({
        userId: 'u-99',
        properties: { plan: 'plus' },
      }),
    };
    const evGroup = {
      ...amplitude.group({
        groupType: 'org',
        groupName: 'ticketon',
      }),
    };
    const evRevenue = {
      ...amplitude.revenue({
        productId: 'ticket-vip',
        price: 25000,
        quantity: 2,
      }),
    };

    expect(loadClient).not.toHaveBeenCalled();

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [amplitude],
    });

    scope.report(evTrack);
    scope.report(evIdentify);
    scope.report(evGroup);
    scope.report(evRevenue);

    await vi.waitFor(() => {
      expect(loadClient).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('seat_selected', { seat_id: 'A-12' });
      expect(setUserId).toHaveBeenCalledWith('u-99');
      expect(identify).toHaveBeenCalledWith({ plan: 'plus' });
      expect(setGroup).toHaveBeenCalledWith('org', 'ticketon');
      expect(revenue).toHaveBeenCalledWith({
        type: 'revenue',
        productId: 'ticket-vip',
        price: 25000,
        quantity: 2,
      });
    });
  });

  it('Google (GA4 / GTM): supports .track() and clears stale ecommerce via { ecommerce: null } on .ecommerce()', () => {
    const win = window as unknown as {
      gtag?: undefined;
      dataLayer?: unknown[];
    };
    delete win.gtag;
    win.dataLayer = [];

    const google = createGoogleAdapter<{
      listing_viewed: { value: number };
    }>({
      measurementId: 'G-TEST123',
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [google],
    });

    scope.report({
      ...google.track({
        eventName: 'listing_viewed',
        params: { value: 5000 },
      }),
    });

    scope.report({
      ...google.ecommerce({
        eventName: 'purchase',
        ecommerce: { transaction_id: 'T-1', value: 12000 },
      }),
    });

    expect(win.dataLayer).toEqual([
      {
        event: 'listing_viewed',
        send_to: 'G-TEST123',
        value: 5000,
      },
      { ecommerce: null },
      {
        event: 'purchase',
        ecommerce: { transaction_id: 'T-1', value: 12000 },
      },
    ]);
  });

  it('Yandex.Metrika: supports .track() / .reachGoal(), .hit(), and .userParams()', () => {
    const ym = vi.fn();
    const yandex = createYandexAdapter<{
      ticket_bought: { price: number };
    }>({
      counterId: 998877,
      ym,
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [yandex],
    });

    scope.report({
      ...yandex.track({
        eventName: 'ticket_bought',
        params: { price: 15000 },
      }),
    });
    scope.report({
      ...yandex.hit({ url: '/listings/42', options: { title: 'Concert' } }),
    });
    scope.report({
      ...yandex.userParams({ userId: 'u-1', params: { vip: true } }),
    });

    expect(ym).toHaveBeenNthCalledWith(
      1,
      998877,
      'reachGoal',
      'ticket_bought',
      { price: 15000 },
    );
    expect(ym).toHaveBeenNthCalledWith(2, 998877, 'hit', '/listings/42', {
      title: 'Concert',
    });
    expect(ym).toHaveBeenNthCalledWith(3, 998877, 'userParams', {
      UserID: 'u-1',
      vip: true,
    });
  });

  it('PostHog & Mixpanel: deliver .track() and .identify() calls together from one event', () => {
    const phCapture = vi.fn();
    const phIdentify = vi.fn();
    const mpTrack = vi.fn();
    const mpIdentify = vi.fn();
    const mpPeopleSet = vi.fn();

    const posthog = createPostHogAdapter<{ signed_in: { method: string } }>({
      client: { capture: phCapture, identify: phIdentify },
    });
    const mixpanel = createMixpanelAdapter<{ signed_in: { method: string } }>({
      client: {
        track: mpTrack,
        identify: mpIdentify,
        people: { set: mpPeopleSet },
      },
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [posthog, mixpanel],
    });

    scope.report({
      ...posthog.track({ eventName: 'signed_in', params: { method: 'oauth' } }),
      ...mixpanel.track({
        eventName: 'signed_in',
        params: { method: 'oauth' },
      }),
    });

    scope.report({
      ...posthog.identify({
        distinctId: 'user-7',
        properties: { role: 'buyer' },
      }),
      ...mixpanel.identify({
        distinctId: 'user-7',
        properties: { role: 'buyer' },
      }),
    });

    expect(phCapture).toHaveBeenCalledWith('signed_in', { method: 'oauth' });
    expect(mpTrack).toHaveBeenCalledWith('signed_in', { method: 'oauth' });
    expect(phIdentify).toHaveBeenCalledWith('user-7', { role: 'buyer' });
    expect(mpIdentify).toHaveBeenCalledWith('user-7');
    expect(mpPeopleSet).toHaveBeenCalledWith({ role: 'buyer' });
  });

  it('Webhook & Console: send HTTP keepalive POST and formatted logs via .track()', async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));
    const logSpy = vi.fn();

    const webhook = createWebhookAdapter<{ order_paid: { orderId: string } }>({
      endpoint: 'https://analytics.example.test/collect',
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    const logger = createConsoleAdapter<{ order_paid: { orderId: string } }>({
      prefix: '[test]',
      logger: logSpy,
    });

    const scope = createAnalyticsScope({
      isServer: false,
      registry: null,
      adapters: [webhook, logger],
    });

    scope.report({
      ...webhook.track({
        eventName: 'order_paid',
        params: { orderId: 'ORD-1' },
      }),
      ...logger.track({
        eventName: 'order_paid',
        params: { orderId: 'ORD-1' },
      }),
    });

    expect(logSpy).toHaveBeenCalledWith('[test] order_paid', {
      orderId: 'ORD-1',
    });
    expect(fetchFn).toHaveBeenCalledWith(
      'https://analytics.example.test/collect',
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        body: JSON.stringify({
          eventName: 'order_paid',
          params: { orderId: 'ORD-1' },
        }),
      }),
    );
  });
});
