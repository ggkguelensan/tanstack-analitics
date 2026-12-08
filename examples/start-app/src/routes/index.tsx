import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';
import {
  useAnalyticsScope,
  useFact,
  useScopedStore,
} from 'tanstack-analitics/react';
import { listingListQO } from '@/entities/listing/listing.qo';
import {
  applyCatalogSort,
  catalogFacts,
  catalogSortStore,
  type CatalogSort,
} from '@/features/catalog/catalog.model';

export const Route = createFileRoute('/')({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(listingListQO());
  },
  component: CatalogPage,
});

function CatalogPage() {
  const scope = useAnalyticsScope();
  const { data: listings } = useSuspenseQuery(listingListQO());
  const [sort] = useScopedStore(catalogSortStore, (s) => s.sort);
  const emitCatalogViewed = useFact(catalogFacts.catalogViewed);
  const emitPromoCtaClicked = useFact(catalogFacts.promoCtaClicked);

  // Emits domain fact on screen entry. Even in React StrictMode (double effect) or Suspense remounts,
  // `createCatalogViewed` sets `key: ['catalog_viewed', app.visitId]`, so unified report deduplicates it!
  // Navigating away to `/listings/$listingId` and coming back increments `visitId` in Router `onLoad`,
  // so returning to the catalog sends a fresh `catalog_viewed`!
  useEffect(() => {
    emitCatalogViewed();
  }, [emitCatalogViewed]);

  const sortedListings = [...listings].sort((a, b) => {
    if (sort === 'price_asc') return a.basePrice - b.basePrice;
    if (sort === 'price_desc') return b.basePrice - a.basePrice;
    return 0;
  });

  const sortOptions: { value: CatalogSort; label: string }[] = [
    { value: 'recommended', label: 'Рекомендуемые' },
    { value: 'price_asc', label: 'Сначала дешевле' },
    { value: 'price_desc', label: 'Сначала дороже' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <section
        style={{
          background: 'linear-gradient(135deg, #1e3a8a, #3b82f6)',
          color: '#ffffff',
          borderRadius: 12,
          padding: 20,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>
            Афиша событий (модель аналитики на фактах)
          </h1>
          <p style={{ margin: 0, opacity: 0.9, fontSize: 14 }}>
            Проверьте режимы идентичности: «один раз за визит», «только
            изменения» (сортировка A → B → A) и «каждый клик» (промо CTA).
          </p>
        </div>
        <button
          type="button"
          onClick={() => emitPromoCtaClicked({ placement: 'hero' })}
          style={{
            background: '#facc15',
            color: '#0f172a',
            border: 'none',
            borderRadius: 8,
            padding: '10px 16px',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          Промо-баннер (без key — каждый клик)
        </button>
      </section>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#ffffff',
          padding: '12px 16px',
          borderRadius: 10,
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: '#475569', fontWeight: 600 }}>
            Сортировка (key + value «только изменения»):
          </span>
          {sortOptions.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => applyCatalogSort(scope, opt.value)}
              style={{
                background: sort === opt.value ? '#2563eb' : '#f1f5f9',
                color: sort === opt.value ? '#ffffff' : '#334155',
                border: 'none',
                borderRadius: 6,
                padding: '6px 12px',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => emitCatalogViewed()}
          style={{
            background: '#f8fafc',
            color: '#475569',
            border: '1px solid #cbd5e1',
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 12,
            cursor: 'pointer',
          }}
        >
          Симулировать ремаунт экрана (повтор подавится)
        </button>
      </div>

      <div style={{ display: 'grid', gap: 14 }}>
        {sortedListings.map((item) => (
          <article
            key={item.id}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: 12,
              padding: 18,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
                {item.venue} · {item.date} · tier: {item.sellerTier}
              </div>
              <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>{item.title}</h2>
              <div style={{ fontWeight: 700, color: '#0f172a' }}>
                от {item.basePrice.toLocaleString('ru-RU')} ₸
              </div>
            </div>

            <Link
              to="/listings/$listingId"
              params={{ listingId: item.id }}
              style={{
                background: '#0f172a',
                color: '#ffffff',
                textDecoration: 'none',
                padding: '10px 16px',
                borderRadius: 8,
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              Выбрать сектор →
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
