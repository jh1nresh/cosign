import {
  ComputedLineItem,
  ItemSelectionInput,
  PricingItem,
  PricingSummary,
} from "./types";

export class PricingValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "PricingValidationError";
    this.statusCode = statusCode;
  }
}

export function assertNonNegativeSafeInt(value: unknown, fieldName: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new PricingValidationError(`${fieldName} must be an integer.`);
  }
  if (value < 0) {
    throw new PricingValidationError(`${fieldName} cannot be negative.`);
  }
  return value;
}

export function validateTaxBps(taxBps: number): number {
  assertNonNegativeSafeInt(taxBps, "taxBps");
  if (taxBps > 10_000) {
    throw new PricingValidationError("taxBps cannot exceed 10000 (100%).");
  }
  return taxBps;
}

export function validateDepositPercent(depositPercent: number): number {
  assertNonNegativeSafeInt(depositPercent, "depositPercent");
  if (depositPercent > 100) {
    throw new PricingValidationError("depositPercent cannot exceed 100.");
  }
  return depositPercent;
}

export function validatePricingItem(item: PricingItem): PricingItem {
  assertNonNegativeSafeInt(item.unitPriceCents, `item(${item.id}).unitPriceCents`);
  if (item.unitPriceCents > 100_000_000_00) {
    throw new PricingValidationError(`item(${item.id}).unitPriceCents exceeds safe ceiling.`);
  }
  if (!Number.isInteger(item.minQty) || item.minQty < 1) {
    throw new PricingValidationError(`item(${item.id}).minQty must be an integer >= 1.`);
  }
  if (!Number.isInteger(item.maxQty) || item.maxQty < item.minQty || item.maxQty > 10_000) {
    throw new PricingValidationError(
      `item(${item.id}).maxQty must be an integer between minQty and 10000.`
    );
  }
  if (!Number.isInteger(item.quantity) || item.quantity < item.minQty || item.quantity > item.maxQty) {
    throw new PricingValidationError(
      `item(${item.id}).quantity must be an integer between ${item.minQty} and ${item.maxQty}.`
    );
  }
  if (item.billingCycle !== "one_time" && item.billingCycle !== "monthly") {
    throw new PricingValidationError(`item(${item.id}).billingCycle must be 'one_time' or 'monthly'.`);
  }
  return item;
}

/**
 * Pure integer-cent deterministic proposal pricing calculator.
 * - Zero floating point arithmetic in money calculations.
 * - Half-up integer rounding for tax (basis points / 10000) and deposit (percent / 100).
 * - Enforces required items (cannot be deselected) and quantity min/max bounds.
 * - Rejects unknown item IDs when selections are explicitly provided.
 */
export function calculateProposalTotals(
  items: PricingItem[],
  selections?: ItemSelectionInput[],
  taxBps = 0,
  depositPercent = 50,
  currency = "USD"
): PricingSummary {
  const validTaxBps = validateTaxBps(taxBps);
  const validDepositPercent = validateDepositPercent(depositPercent);

  const itemMap = new Map<string, PricingItem>();
  for (const item of items) {
    validatePricingItem(item);
    itemMap.set(item.id, item);
  }

  const selectionMap = new Map<string, ItemSelectionInput>();
  if (selections) {
    for (const sel of selections) {
      if (!itemMap.has(sel.itemId)) {
        throw new PricingValidationError(`Unknown pricing item id: ${sel.itemId}`);
      }
      selectionMap.set(sel.itemId, sel);
    }
  }

  const selectedItems: ComputedLineItem[] = [];
  let oneTimeSubtotalCents = 0;
  let monthlySubtotalCents = 0;

  for (const item of items) {
    const sel = selectionMap.get(item.id);

    // Required items are ALWAYS included regardless of client attempt to uncheck them
    let isIncluded: boolean;
    if (!item.isOptional) {
      if (sel && sel.selected === false) {
        throw new PricingValidationError(
          `Required item "${item.name}" cannot be deselected.`
        );
      }
      isIncluded = true;
    } else if (sel !== undefined) {
      isIncluded = Boolean(sel.selected);
    } else {
      isIncluded = Boolean(item.selectedByDefault);
    }

    if (!isIncluded) continue;

    // Resolve and strictly validate quantity
    let quantity = item.quantity;
    if (sel !== undefined) {
      if (!Number.isInteger(sel.quantity)) {
        throw new PricingValidationError(`Quantity for "${item.name}" must be an integer.`);
      }
      if (!item.allowQuantityChange) {
        if (sel.quantity !== item.quantity) {
          throw new PricingValidationError(
            `Quantity for "${item.name}" is fixed at ${item.quantity}.`
          );
        }
        quantity = item.quantity;
      } else {
        if (sel.quantity < item.minQty || sel.quantity > item.maxQty) {
          throw new PricingValidationError(
            `Quantity for "${item.name}" must be between ${item.minQty} and ${item.maxQty}.`
          );
        }
        quantity = sel.quantity;
      }
    }

    const lineTotalCents = item.unitPriceCents * quantity;
    if (!Number.isSafeInteger(lineTotalCents)) {
      throw new PricingValidationError("Computed line total exceeds safe integer bounds.");
    }

    if (item.billingCycle === "monthly") {
      monthlySubtotalCents += lineTotalCents;
    } else {
      oneTimeSubtotalCents += lineTotalCents;
    }

    selectedItems.push({
      id: item.id,
      name: item.name,
      description: item.description,
      unitPriceCents: item.unitPriceCents,
      billingCycle: item.billingCycle,
      isOptional: item.isOptional,
      quantity,
      lineTotalCents,
    });
  }

  const subtotalCents = oneTimeSubtotalCents + monthlySubtotalCents;

  // Integer half-up rounding using BigInt to prevent any overflow or floating-point drift
  const taxCents = Number(
    (BigInt(subtotalCents) * BigInt(validTaxBps) + 5_000n) / 10_000n
  );
  const totalCents = subtotalCents + taxCents;

  const depositCents = Number(
    (BigInt(totalCents) * BigInt(validDepositPercent) + 50n) / 100n
  );
  const balanceDueLaterCents = totalCents - depositCents;

  return {
    currency,
    selectedItems,
    oneTimeSubtotalCents,
    monthlySubtotalCents,
    subtotalCents,
    taxBps: validTaxBps,
    taxCents,
    totalCents,
    depositPercent: validDepositPercent,
    depositCents,
    balanceDueLaterCents,
  };
}

export function defaultSelectionsForItems(items: PricingItem[]): ItemSelectionInput[] {
  return items.map((item) => ({
    itemId: item.id,
    selected: !item.isOptional || item.selectedByDefault,
    quantity: item.quantity,
  }));
}

export function formatCents(cents: number, currency = "USD"): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safeCents < 0;
  const absCents = Math.abs(safeCents);
  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;

  const symbol = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  const formattedDollars = dollars.toLocaleString("en-US");
  const centsStr = remainder === 0 ? "" : `.${String(remainder).padStart(2, "0")}`;
  return `${negative ? "-" : ""}${symbol}${formattedDollars}${centsStr}`;
}

export function formatCentsExact(cents: number, currency = "USD"): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safeCents < 0;
  const absCents = Math.abs(safeCents);
  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;
  const symbol = currency === "EUR" ? "€" : currency === "GBP" ? "£" : "$";
  return `${negative ? "-" : ""}${symbol}${dollars.toLocaleString("en-US")}.${String(remainder).padStart(2, "0")}`;
}

export function formatTaxBps(taxBps: number): string {
  const pct = taxBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/0$/, "")}%`;
}
