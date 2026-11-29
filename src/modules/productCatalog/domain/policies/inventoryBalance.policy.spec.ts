import { describe, expect, it } from 'vitest';

import { applyInventoryDelta } from './inventoryBalance.policy.js';

describe('inventory balance', () => {
  it('applies fractional entries and exits exactly', () => {
    expect(applyInventoryDelta(1000, 125)).toBe(1125);
    expect(applyInventoryDelta(1125, -1125)).toBe(0);
  });

  it('rejects negative balances, zero movements and overflow', () => {
    expect(() => applyInventoryDelta(1000, -1001)).toThrow('INSUFFICIENT_INVENTORY');
    expect(() => applyInventoryDelta(1000, 0)).toThrow('INVALID_INVENTORY_QUANTITY');
    expect(() => applyInventoryDelta(1000, 0.5)).toThrow('INVALID_INVENTORY_QUANTITY');
    expect(() => applyInventoryDelta(2147483647, 1)).toThrow('INVALID_INVENTORY_QUANTITY');
  });
});
