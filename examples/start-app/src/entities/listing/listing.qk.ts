export const listingQK = {
  all: () => ['listing'] as const,
  lists: () => [...listingQK.all(), 'list'] as const,
  list: () => [...listingQK.lists()] as const,
  details: () => [...listingQK.all(), 'detail'] as const,
  detail: (params: { listingId: string }) =>
    [...listingQK.details(), params] as const,
} as const;
