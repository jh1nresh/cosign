import {
  ComputedLineItem,
  ItemSelectionInput,
  PricingItem,
  PricingSummary,
} from "./types";

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const CURRENCY_SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" };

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
 * Pure integer-cent deterministic proposal pricing calculator using BigInt arithmetic
 * to eliminate float drift and detect safe-integer overflow across all totals.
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

  const seenItemIds = new Set<string>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (seenItemIds.has(item.id)) {
      throw new PricingValidationError(`Duplicate pricing item id: ${item.id}`);
    }
    seenItemIds.add(item.id);
    validatePricingItem(item);
  }

  let selectionMap: Map<string, ItemSelectionInput> | null = null;
  if (selections) {
    selectionMap = new Map<string, ItemSelectionInput>();
    for (let i = 0; i < selections.length; i++) {
      const sel = selections[i];
      if (!seenItemIds.has(sel.itemId)) {
        throw new PricingValidationError(`Unknown pricing item id: ${sel.itemId}`);
      }
      if (selectionMap.has(sel.itemId)) {
        throw new PricingValidationError(`Duplicate selection for item id: ${sel.itemId}`);
      }
      selectionMap.set(sel.itemId, sel);
    }
  }

  const selectedItems: ComputedLineItem[] = [];
  let oneTimeBig = 0n;
  let monthlyBig = 0n;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const sel = selectionMap ? selectionMap.get(item.id) : undefined;

    let isIncluded: boolean;
    if (!item.isOptional) {
      if (sel && sel.selected === false) {
        throw new PricingValidationError(`Required item "${item.name}" cannot be deselected.`);
      }
      isIncluded = true;
    } else if (sel !== undefined) {
      isIncluded = Boolean(sel.selected);
    } else {
      isIncluded = Boolean(item.selectedByDefault);
    }

    if (!isIncluded) continue;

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

    const lineBig = BigInt(item.unitPriceCents) * BigInt(quantity);
    if (lineBig > MAX_SAFE_BIGINT) {
      throw new PricingValidationError("Computed line total exceeds safe integer bounds.");
    }

    if (item.billingCycle === "monthly") {
      monthlyBig += lineBig;
    } else {
      oneTimeBig += lineBig;
    }

    selectedItems.push({
      id: item.id,
      name: item.name,
      description: item.description,
      unitPriceCents: item.unitPriceCents,
      billingCycle: item.billingCycle,
      isOptional: item.isOptional,
      quantity,
      lineTotalCents: Number(lineBig),
    });
  }

  const subtotalBig = oneTimeBig + monthlyBig;
  const taxBig = (subtotalBig * BigInt(validTaxBps) + 5_000n) / 10_000n;
  const totalBig = subtotalBig + taxBig;
  if (totalBig > MAX_SAFE_BIGINT) {
    throw new PricingValidationError("Computed proposal total exceeds safe integer bounds.");
  }

  const depositBig = (totalBig * BigInt(validDepositPercent) + 50n) / 100n;
  const balanceBig = totalBig - depositBig;

  return {
    currency,
    selectedItems,
    oneTimeSubtotalCents: Number(oneTimeBig),
    monthlySubtotalCents: Number(monthlyBig),
    subtotalCents: Number(subtotalBig),
    taxBps: validTaxBps,
    taxCents: Number(taxBig),
    totalCents: Number(totalBig),
    depositPercent: validDepositPercent,
    depositCents: Number(depositBig),
    balanceDueLaterCents: Number(balanceBig),
  };
}

export function defaultSelectionsForItems(items: PricingItem[]): ItemSelectionInput[] {
  return items.map((item) => ({
    itemId: item.id,
    selected: !item.isOptional || item.selectedByDefault,
    quantity: item.quantity,
  }));
}

function formatMoney(cents: number, currency: string, alwaysShowCents: boolean): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const absCents = Math.abs(safeCents);
  const dollars = Math.floor(absCents / 100).toLocaleString("en-US");
  const remainder = absCents % 100;
  const symbol = CURRENCY_SYMBOLS[currency] ?? "$";
  const centsStr =
    alwaysShowCents || remainder !== 0 ? `.${String(remainder).padStart(2, "0")}` : "";
  return `${safeCents < 0 ? "-" : ""}${symbol}${dollars}${centsStr}`;
}

export function formatCents(cents: number, currency = "USD"): string {
  return formatMoney(cents, currency, false);
}

export function formatCentsExact(cents: number, currency = "USD"): string {
  return formatMoney(cents, currency, true);
}

export function formatTaxBps(taxBps: number): string {
  const pct = taxBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/0$/, "")}%`;
}
