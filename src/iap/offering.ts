export interface OfferingPackages<T> {
  monthly: T | null;
  annual: T | null;
}

/** Returns purchasable subscription packages, or null when none are configured. */
export function subscriptionOptions<T>(offering: OfferingPackages<T> | null): OfferingPackages<T> | null {
  if (!offering || (!offering.monthly && !offering.annual)) return null;
  return offering;
}
