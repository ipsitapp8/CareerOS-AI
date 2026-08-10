import { describe, it, expect } from 'vitest';
import { calculateConversionRates } from './analytics';

describe('calculateConversionRates', () => {
  it('returns zeroes for an empty pipeline rather than NaN', () => {
    expect(calculateConversionRates([])).toEqual({
      applicationRate: 0,
      interviewRate: 0,
      offerRate: 0,
      rejectionRate: 0,
    });
  });

  it('excludes wishlist entries from the submitted-application denominator', () => {
    const rates = calculateConversionRates([
      { stage: 'wishlist', count: 10 },
      { stage: 'applied', count: 5 },
      { stage: 'offer', count: 5 },
    ]);

    // 10 submitted of 20 tracked.
    expect(rates.applicationRate).toBe(50);
    // 5 offers of 10 submitted — the wishlist must not dilute this.
    expect(rates.offerRate).toBe(50);
  });

  it('counts offers as having reached the interview stage', () => {
    const rates = calculateConversionRates([
      { stage: 'applied', count: 6 },
      { stage: 'interviewing', count: 2 },
      { stage: 'offer', count: 2 },
    ]);

    // 4 of 10 submitted got to an interview or past it.
    expect(rates.interviewRate).toBe(40);
  });

  it('computes the rejection rate against submitted applications', () => {
    const rates = calculateConversionRates([
      { stage: 'applied', count: 1 },
      { stage: 'rejected', count: 3 },
    ]);

    expect(rates.rejectionRate).toBe(75);
  });

  it('reports zero interview and offer rates when nothing has been submitted', () => {
    const rates = calculateConversionRates([{ stage: 'wishlist', count: 12 }]);

    expect(rates.applicationRate).toBe(0);
    expect(rates.interviewRate).toBe(0);
    expect(rates.offerRate).toBe(0);
    expect(rates.rejectionRate).toBe(0);
  });

  it('rounds to a single decimal place', () => {
    const rates = calculateConversionRates([
      { stage: 'applied', count: 2 },
      { stage: 'offer', count: 1 },
    ]);

    // 1/3 = 33.333… → 33.3
    expect(rates.offerRate).toBe(33.3);
  });

  it('ignores unknown stage names', () => {
    const rates = calculateConversionRates([
      { stage: 'applied', count: 1 },
      { stage: 'ghosted', count: 99 },
    ]);

    expect(rates.applicationRate).toBe(100);
  });

  it('reports a full funnel when every application converted', () => {
    const rates = calculateConversionRates([{ stage: 'offer', count: 4 }]);

    expect(rates).toEqual({
      applicationRate: 100,
      interviewRate: 100,
      offerRate: 100,
      rejectionRate: 0,
    });
  });
});
