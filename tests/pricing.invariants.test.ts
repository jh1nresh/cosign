import { describe, expect, it } from "vitest";
import {
  calculateProposalTotals,
  PricingValidationError,
} from "../src/lib/pricing";
import { ItemSelectionInput, PricingItem } from "../src/lib/types";

// Deterministic PRNG (mulberry32) for reproducible property-based tests
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("Integer-cent pricing & deposit invariants", () => {
  it("satisfies zero float drift and exact accounting bounds across 200 randomized scenarios", () => {
    const rand = createRng(20261203);

    for (let trial = 0; trial < 200; trial++) {
      const itemCount = 1 + Math.floor(rand() * 8);
      const items: PricingItem[] = [];
      const selections: ItemSelectionInput[] = [];

      for (let i = 0; i < itemCount; i++) {
        const isOptional = i > 0 && rand() > 0.35;
        const allowQuantityChange = rand() > 0.5;
        const minQty = 1 + Math.floor(rand() * 2);
        const maxQty = allowQuantityChange ? minQty + 1 + Math.floor(rand() * 10) : minQty;
        const defaultQty = minQty;
        const unitPriceCents = Math.floor(rand() * 2_500_000); // $0 .. $25,000 in exact cents

        items.push({
          id: `item_${i}`,
          name: `Deliverable ${i}`,
          description: `Generated item ${i}`,
          unitPriceCents,
          billingCycle: rand() > 0.7 ? "monthly" : "one_time",
          isOptional,
          selectedByDefault: !isOptional || rand() > 0.5,
          quantity: defaultQty,
          minQty,
          maxQty,
          allowQuantityChange,
        });

        const chosenQty = allowQuantityChange
          ? minQty + Math.floor(rand() * (maxQty - minQty + 1))
          : defaultQty;

        selections.push({
          itemId: `item_${i}`,
          selected: isOptional ? rand() > 0.4 : true,
          quantity: chosenQty,
        });
      }

      const taxBps = Math.floor(rand() * 2501); // 0% .. 25.00%
      const depositPercent = Math.floor(rand() * 101); // 0% .. 100%

      const result = calculateProposalTotals(items, selections, taxBps, depositPercent, "USD");

      // Strict integer safety (zero float drift)
      expect(Number.isSafeInteger(result.oneTimeSubtotalCents)).toBe(true);
      expect(Number.isSafeInteger(result.monthlySubtotalCents)).toBe(true);
      expect(Number.isSafeInteger(result.subtotalCents)).toBe(true);
      expect(Number.isSafeInteger(result.taxCents)).toBe(true);
      expect(Number.isSafeInteger(result.totalCents)).toBe(true);
      expect(Number.isSafeInteger(result.depositCents)).toBe(true);
      expect(Number.isSafeInteger(result.balanceDueLaterCents)).toBe(true);

      // Non-negative accounting invariants
      expect(result.oneTimeSubtotalCents).toBeGreaterThanOrEqual(0);
      expect(result.monthlySubtotalCents).toBeGreaterThanOrEqual(0);
      expect(result.subtotalCents).toBe(
        result.oneTimeSubtotalCents + result.monthlySubtotalCents
      );
      expect(result.taxCents).toBeGreaterThanOrEqual(0);
      expect(result.totalCents).toBe(result.subtotalCents + result.taxCents);

      // Deposit bounds: 0 <= deposit <= total, and deposit + balance === total
      expect(result.depositCents).toBeGreaterThanOrEqual(0);
      expect(result.depositCents).toBeLessThanOrEqual(result.totalCents);
      expect(result.depositCents + result.balanceDueLaterCents).toBe(result.totalCents);

      // Edge exactness checks
      if (depositPercent === 0) expect(result.depositCents).toBe(0);
      if (depositPercent === 100) expect(result.depositCents).toBe(result.totalCents);
      if (taxBps === 0) expect(result.taxCents).toBe(0);
    }
  });

  it("handles notorious float-drift decimals (e.g. $19.99 * 3 with 8.25% tax) with exact cent math", () => {
    const items: PricingItem[] = [
      {
        id: "float_trap",
        name: "Audit Unit",
        description: "Test float precision",
        unitPriceCents: 1999,
        billingCycle: "one_time",
        isOptional: false,
        selectedByDefault: true,
        quantity: 3,
        minQty: 1,
        maxQty: 10,
        allowQuantityChange: true,
      },
    ];
    // 1999 * 3 = 5997 cents
    // tax 825 bps: (5997 * 825 + 5000) / 10000 = 4952525 / 10000 = 495 cents
    // total = 6492 cents
    // 50% deposit = 3246 cents
    const summary = calculateProposalTotals(items, undefined, 825, 50, "USD");
    expect(summary.subtotalCents).toBe(5997);
    expect(summary.taxCents).toBe(495);
    expect(summary.totalCents).toBe(6492);
    expect(summary.depositCents).toBe(3246);
    expect(summary.balanceDueLaterCents).toBe(3246);
  });

  it("rejects deselecting a required item, out-of-bounds quantities, and unknown item IDs", () => {
    const items: PricingItem[] = [
      {
        id: "req_1",
        name: "Base Retainer",
        description: "Required",
        unitPriceCents: 500_000,
        billingCycle: "one_time",
        isOptional: false,
        selectedByDefault: true,
        quantity: 1,
        minQty: 1,
        maxQty: 1,
        allowQuantityChange: false,
      },
      {
        id: "opt_qty",
        name: "Extra Workshops",
        description: "Optional bounded",
        unitPriceCents: 100_000,
        billingCycle: "one_time",
        isOptional: true,
        selectedByDefault: true,
        quantity: 2,
        minQty: 1,
        maxQty: 4,
        allowQuantityChange: true,
      },
    ];

    expect(() =>
      calculateProposalTotals(items, [{ itemId: "req_1", selected: false, quantity: 1 }], 0, 50)
    ).toThrow(PricingValidationError);

    expect(() =>
      calculateProposalTotals(items, [{ itemId: "opt_qty", selected: true, quantity: 5 }], 0, 50)
    ).toThrow(PricingValidationError);

    expect(() =>
      calculateProposalTotals(items, [{ itemId: "opt_qty", selected: true, quantity: 1.5 }], 0, 50)
    ).toThrow(PricingValidationError);

    expect(() =>
      calculateProposalTotals(items, [{ itemId: "ghost_item", selected: true, quantity: 1 }], 0, 50)
    ).toThrow(PricingValidationError);
  });
});
