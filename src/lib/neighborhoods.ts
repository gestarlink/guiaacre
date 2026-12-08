type NeighborhoodReference = {
  id: string | number;
  slug: string;
};

export function matchesNeighborhood(
  business: { neighborhood_id: string | number | null | undefined },
  neighborhood: NeighborhoodReference,
): boolean {
  if (business.neighborhood_id == null) return false;
  const storedValue = String(business.neighborhood_id);
  return storedValue === neighborhood.slug || storedValue === String(neighborhood.id);
}
