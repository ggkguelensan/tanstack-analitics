import { mutationOptions } from '@tanstack/react-query';
import { connectAnalytics, createFact } from 'tanstack-analitics';
import { emitQueryFact } from 'tanstack-analitics/query';
import { checkoutAnalytics } from './analytics/checkout.analytics-connection';
import { listingQK } from './listing.qk';
import {
  purchaseTicketTransport,
  type PurchaseTicketRequest,
} from './listing.transport';

/**
 * Domain facts owned by the checkout mutation module.
 * Notice: request submission and server response are TWO distinct facts!
 * This module knows nothing about Amplitude or Google Analytics.
 */
export const checkoutFacts = {
  checkoutSubmitted: createFact<{
    readonly listingId: string;
    readonly sectorId: number | null;
  }>('checkout/submitted'),
  checkoutSucceeded: createFact<{
    readonly listingId: string;
    readonly orderId: string;
    readonly paidPrice: number;
  }>('checkout/succeeded'),
};

export const listingPurchaseMO = () =>
  mutationOptions({
    mutationFn: (variables: PurchaseTicketRequest) =>
      purchaseTicketTransport(variables),
    onMutate: (variables, { client }) => {
      emitQueryFact(client, checkoutFacts.checkoutSubmitted, {
        listingId: variables.listingId,
        sectorId: variables.sectorId,
      });
    },
    onSuccess: async (result, variables, _onMutateResult, { client }) => {
      client.setQueryData(
        listingQK.detail({ listingId: variables.listingId }),
        result.updatedListing,
      );
      await client.invalidateQueries({ queryKey: listingQK.lists() });

      emitQueryFact(client, checkoutFacts.checkoutSucceeded, {
        listingId: result.listingId,
        orderId: result.orderId,
        paidPrice: result.paidPrice,
      });
    },
  });

// Last statement of owner module: co-splits analytics with the owner chunk!
connectAnalytics({ connection: checkoutAnalytics, facts: checkoutFacts });
