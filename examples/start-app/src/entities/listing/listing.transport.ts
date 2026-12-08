export interface ListingSector {
  readonly id: number;
  readonly name: string;
  readonly availableSeats: number;
  readonly price: number;
}

export interface Listing {
  readonly id: string;
  readonly title: string;
  readonly venue: string;
  readonly date: string;
  readonly basePrice: number;
  readonly sellerTier: 'verified' | 'gold' | 'standard';
  readonly sectors: readonly ListingSector[];
}

const INITIAL_LISTINGS: Listing[] = [
  {
    id: 'dimash-almaty',
    title: 'Dimash Qudaibergen — Stranger Tour',
    venue: 'Almaty Arena',
    date: '2026-12-20 19:30',
    basePrice: 18000,
    sellerTier: 'gold',
    sectors: [
      { id: 101, name: 'Fan Zone A', availableSeats: 14, price: 28000 },
      { id: 204, name: 'Sector B4 (Tribune)', availableSeats: 32, price: 18000 },
      { id: 305, name: 'VIP Lounge', availableSeats: 4, price: 55000 },
    ],
  },
  {
    id: 'kairat-match',
    title: 'FC Kairat vs FC Astana — Super Cup',
    venue: 'Central Stadium',
    date: '2026-12-22 17:00',
    basePrice: 5000,
    sellerTier: 'verified',
    sectors: [
      { id: 12, name: 'West Stand 12', availableSeats: 45, price: 7500 },
      { id: 18, name: 'East Stand 18', availableSeats: 80, price: 5000 },
    ],
  },
  {
    id: 'nutcracker-ballet',
    title: 'Щелкунчик — Новогодний балет',
    venue: 'КазНТОБ им. Абая',
    date: '2026-12-28 18:30',
    basePrice: 12000,
    sellerTier: 'standard',
    sectors: [
      { id: 1, name: 'Партер (ряды 1–5)', availableSeats: 9, price: 22000 },
      { id: 2, name: 'Амфитеатр', availableSeats: 21, price: 12000 },
    ],
  },
];

let listingsDb: Listing[] = structuredClone(INITIAL_LISTINGS);

export async function fetchListings(): Promise<readonly Listing[]> {
  return structuredClone(listingsDb);
}

export async function fetchListingById(listingId: string): Promise<Listing> {
  const found = listingsDb.find((item) => item.id === listingId);
  if (!found) {
    throw new Error(`Listing "${listingId}" not found`);
  }
  return structuredClone(found);
}

export interface PurchaseTicketRequest {
  readonly listingId: string;
  readonly sectorId: number | null;
}

export interface PurchaseTicketResponse {
  readonly orderId: string;
  readonly listingId: string;
  readonly sectorId: number | null;
  readonly paidPrice: number;
  readonly updatedListing: Listing;
}

export async function purchaseTicketTransport(
  req: PurchaseTicketRequest,
): Promise<PurchaseTicketResponse> {
  await new Promise((resolve) => setTimeout(resolve, 180));

  const idx = listingsDb.findIndex((item) => item.id === req.listingId);
  if (idx === -1) {
    throw new Error(`Listing "${req.listingId}" not found`);
  }

  const current = listingsDb[idx]!;
  const chosenSector =
    current.sectors.find((s) => s.id === req.sectorId) ?? current.sectors[0]!;

  const updatedListing: Listing = {
    ...current,
    sectors: current.sectors.map((s) =>
      s.id === chosenSector.id
        ? { ...s, availableSeats: Math.max(0, s.availableSeats - 1) }
        : s,
    ),
  };

  listingsDb = listingsDb.map((item, i) => (i === idx ? updatedListing : item));

  return {
    orderId: `ORD-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    listingId: current.id,
    sectorId: chosenSector.id,
    paidPrice: chosenSector.price,
    updatedListing,
  };
}
