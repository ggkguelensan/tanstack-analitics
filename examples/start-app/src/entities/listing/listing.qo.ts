import { queryOptions } from '@tanstack/react-query';
import { listingQK } from './listing.qk';
import { fetchListingById, fetchListings } from './listing.transport';

export const listingListQO = () =>
  queryOptions({
    queryKey: listingQK.list(),
    queryFn: () => fetchListings(),
    staleTime: 30_000,
  });

export const listingDetailQO = ({ listingId }: { listingId: string }) =>
  queryOptions({
    queryKey: listingQK.detail({ listingId }),
    queryFn: () => fetchListingById(listingId),
    staleTime: 30_000,
  });
