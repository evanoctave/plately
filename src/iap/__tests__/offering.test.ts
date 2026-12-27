import { subscriptionOptions } from '../offering';

describe('subscriptionOptions', () => {
  it('returns null when RevenueCat has no purchasable packages', () => {
    expect(subscriptionOptions(null)).toBeNull();
    expect(subscriptionOptions({ monthly: null, annual: null })).toBeNull();
  });

  it('keeps each available package for the paywall', () => {
    const monthly = { identifier: '$rc_monthly' };
    const annual = { identifier: '$rc_annual' };

    expect(subscriptionOptions({ monthly, annual })).toEqual({ monthly, annual });
  });
});
