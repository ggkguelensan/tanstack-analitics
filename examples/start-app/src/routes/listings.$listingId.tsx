import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';
import {
  useAnalyticsScope,
  useFact,
  useScopedStore,
} from 'tanstack-analitics/react';
import { listingPurchaseMO } from '@/entities/listing/listing.mo';
import { listingDetailQO } from '@/entities/listing/listing.qo';
import {
  listingDetailsFacts,
  sectorSelectionStore,
  selectListingSector,
} from '@/features/listing-details/listing-details.model';

export const Route = createFileRoute('/listings/$listingId')({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      listingDetailQO({ listingId: params.listingId }),
    );
  },
  component: ListingDetailsPage,
});

function ListingDetailsPage() {
  const { listingId } = Route.useParams();
  const scope = useAnalyticsScope();
  const { data: listing } = useSuspenseQuery(listingDetailQO({ listingId }));
  const [selectedSectorId] = useScopedStore(
    sectorSelectionStore,
    (s) => s.selectedByListing[listingId] ?? null,
  );
  const emitListingViewed = useFact(listingDetailsFacts.listingViewed);

  // Notice: ZERO analytics calls in useMutation callbacks!
  // `listingPurchaseMO` publishes `checkoutSubmitted` and `checkoutSucceeded` domain facts directly.
  const purchaseMutation = useMutation(listingPurchaseMO());

  const activeSector =
    listing.sectors.find((s) => s.id === selectedSectorId) ??
    listing.sectors[0]!;

  useEffect(() => {
    emitListingViewed({
      listingId: listing.id,
      price: activeSector.price,
    });
  }, [emitListingViewed, listing.id]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <Link
          to="/"
          style={{
            color: '#2563eb',
            textDecoration: 'none',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          ← Назад в каталог (сменит pathname → новый visitId!)
        </Link>
      </div>

      <section
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
          padding: 22,
        }}
      >
        <div style={{ fontSize: 13, color: '#64748b', marginBottom: 4 }}>
          {listing.venue} · {listing.date} · продавец: {listing.sellerTier} (из
          QueryClient в ctx.domain)
        </div>
        <h1 style={{ margin: '0 0 16px', fontSize: 24 }}>{listing.title}</h1>

        <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
          Сектора (входят в key события listing_viewed: смена сектора отправляет
          новое событие, повторный клик по тому же сектору — подавляется)
        </h3>

        <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
          {listing.sectors.map((sector) => {
            const isSelected = selectedSectorId === sector.id;
            return (
              <button
                key={sector.id}
                type="button"
                onClick={() =>
                  selectListingSector(scope, {
                    listingId: listing.id,
                    sectorId: sector.id,
                    price: sector.price,
                  })
                }
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 16px',
                  borderRadius: 8,
                  border: isSelected
                    ? '2px solid #2563eb'
                    : '1px solid #cbd5e1',
                  background: isSelected ? '#eff6ff' : '#ffffff',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, color: '#0f172a' }}>
                    {sector.name} (ID: {sector.id})
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>
                    Доступно мест: {sector.availableSeats}
                  </div>
                </div>
                <div style={{ fontWeight: 700, color: '#1d4ed8' }}>
                  {sector.price.toLocaleString('ru-RU')} ₸
                </div>
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            borderTop: '1px solid #e2e8f0',
            paddingTop: 16,
          }}
        >
          <button
            type="button"
            disabled={purchaseMutation.isPending}
            onClick={() =>
              purchaseMutation.mutate({
                listingId: listing.id,
                sectorId: selectedSectorId,
              })
            }
            style={{
              background: '#16a34a',
              color: '#ffffff',
              border: 'none',
              borderRadius: 8,
              padding: '12px 20px',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {purchaseMutation.isPending
              ? 'Оформляем заказ...'
              : `Купить билет (${activeSector.price.toLocaleString('ru-RU')} ₸)`}
          </button>

          {purchaseMutation.data && (
            <span style={{ fontSize: 13, color: '#15803d', fontWeight: 600 }}>
              Заказ {purchaseMutation.data.orderId} оформлен! (.mo.ts отправил 2
              факта: checkoutSubmitted и checkoutSucceeded)
            </span>
          )}
        </div>
      </section>
    </div>
  );
}
