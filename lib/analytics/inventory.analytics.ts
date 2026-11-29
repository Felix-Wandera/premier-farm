import { InventoryAnalyticsResult, InventoryRunwayItem } from "./types";

export interface RawInventoryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number | null;
}

export interface RawStockOutTx {
  itemId: string;
  quantity: number;
}

export function computeInventoryAnalytics(params: {
  inventoryItems: RawInventoryItem[];
  stockOut30d: RawStockOutTx[];
}): InventoryAnalyticsResult {
  const { inventoryItems, stockOut30d } = params;

  const usedByItem = new Map<string, number>();
  for (const tx of stockOut30d) {
    usedByItem.set(tx.itemId, (usedByItem.get(tx.itemId) || 0) + tx.quantity);
  }

  const inventoryRunway: InventoryRunwayItem[] = inventoryItems.map((item) => {
    const used30d = Number((usedByItem.get(item.id) || 0).toFixed(1));
    const dailyBurnRate = Number((used30d / 30).toFixed(2));
    const estimatedDaysLeft =
      dailyBurnRate > 0 ? Math.round(item.quantity / dailyBurnRate) : null;

    const belowMin = item.minThreshold !== null && item.quantity <= item.minThreshold;
    let status: "CRITICAL" | "REORDER_SOON" | "HEALTHY" = "HEALTHY";
    if (belowMin || (estimatedDaysLeft !== null && estimatedDaysLeft <= 7)) {
      status = "CRITICAL";
    } else if (estimatedDaysLeft !== null && estimatedDaysLeft <= 14) {
      status = "REORDER_SOON";
    }

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      quantity: Number(item.quantity.toFixed(1)),
      unit: item.unit,
      minThreshold: item.minThreshold,
      used30d,
      dailyBurnRate,
      estimatedDaysLeft,
      status,
    };
  });

  inventoryRunway.sort((a, b) => {
    const rank = { CRITICAL: 0, REORDER_SOON: 1, HEALTHY: 2 };
    if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
    return (a.estimatedDaysLeft ?? 9999) - (b.estimatedDaysLeft ?? 9999);
  });

  return {
    items: inventoryRunway,
    criticalCount: inventoryRunway.filter((i) => i.status === "CRITICAL").length,
    reorderSoonCount: inventoryRunway.filter((i) => i.status === "REORDER_SOON").length,
  };
}
