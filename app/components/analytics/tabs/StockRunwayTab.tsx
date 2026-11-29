"use client";

import React from "react";
import { Package } from "lucide-react";
import styles from "../../../(dashboard)/analytics/page.module.css";
import type { AnalyticsDashboardData } from "@/lib/analytics/types";
import EmptyState from "../../ui/EmptyState";

function getRunwayGauge(daysLeft: number | null, status: "CRITICAL" | "REORDER_SOON" | "HEALTHY") {
  if (status === "CRITICAL" || (daysLeft !== null && daysLeft < 7)) {
    return {
      pct: daysLeft !== null ? Math.max(6, Math.min(100, (daysLeft / 30) * 100)) : 8,
      color: "#ef4444",
    };
  }
  if (status === "REORDER_SOON" || (daysLeft !== null && daysLeft <= 14)) {
    return {
      pct: daysLeft !== null ? Math.max(15, Math.min(100, (daysLeft / 30) * 100)) : 35,
      color: "#f59e0b",
    };
  }
  return {
    pct: daysLeft !== null ? Math.max(25, Math.min(100, (daysLeft / 30) * 100)) : 100,
    color: "#10b981",
  };
}

export default function StockRunwayTab({ data }: { data: AnalyticsDashboardData }) {
  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <div>
          <h3 className={styles.cardTitle}>Feed &amp; Supplies Runway</h3>
          <p className={styles.cardSubtitle}>
            Estimated days remaining based on your 30-day ranch consumption rate (30-day gauge)
          </p>
        </div>
      </div>

      {data.inventory.items.length === 0 ? (
        <EmptyState
          variant="compact"
          icon={<Package size={18} />}
          title="No inventory items configured"
          description="Add feed, minerals, or veterinary supplies to track daily burn rate and restock runway."
          actionLabel="Open Inventory"
          actionHref="/inventory"
        />
      ) : (
        <>
          <div className={styles.mobileCardList}>
            {data.inventory.items.map((item) => {
              const gauge = getRunwayGauge(item.estimatedDaysLeft, item.status);
              return (
                <div key={item.id} className={styles.mobileDataCardStatic}>
                  <div className={styles.mobileCardTop}>
                    <div>
                      <strong className={styles.mobileCardTitle}>{item.name}</strong>
                      <span
                        style={{
                          display: "block",
                          fontSize: "0.73rem",
                          color: "var(--color-text-sub)",
                        }}
                      >
                        {item.category}
                      </span>
                    </div>
                    {item.status === "CRITICAL" ? (
                      <span className={styles.badgeCritical}>Restock Now</span>
                    ) : item.status === "REORDER_SOON" ? (
                      <span className={styles.badgeWarn}>Reorder (&lt;14d)</span>
                    ) : (
                      <span className={styles.badgeHealthy}>Healthy</span>
                    )}
                  </div>

                  <div className={styles.runwayTrack}>
                    <div
                      className={styles.runwayFill}
                      style={{ width: `${gauge.pct}%`, backgroundColor: gauge.color }}
                    />
                  </div>

                  <div className={`${styles.mobileMetricsRow} tabular-nums`}>
                    <div>
                      <span>In Stock</span>
                      <strong>
                        {item.quantity} {item.unit}
                      </strong>
                    </div>
                    <div>
                      <span>Daily Use</span>
                      <strong>{item.dailyBurnRate > 0 ? `${item.dailyBurnRate}/d` : "—"}</strong>
                    </div>
                    <div>
                      <span>Days Left</span>
                      <strong>
                        {item.estimatedDaysLeft !== null
                          ? `${item.estimatedDaysLeft} days`
                          : "30+ days"}
                      </strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className={styles.desktopTableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>In Stock</th>
                  <th>30-Day Usage</th>
                  <th>Daily Use</th>
                  <th>30-Day Runway Gauge</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.inventory.items.map((item) => {
                  const gauge = getRunwayGauge(item.estimatedDaysLeft, item.status);
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                      </td>
                      <td>{item.category}</td>
                      <td className="tabular-nums">
                        <strong>{item.quantity}</strong> {item.unit}
                      </td>
                      <td className="tabular-nums">
                        {item.used30d} {item.unit}
                      </td>
                      <td className="tabular-nums">
                        {item.dailyBurnRate > 0 ? `${item.dailyBurnRate} ${item.unit}/d` : "—"}
                      </td>
                      <td className="tabular-nums">
                        <div className={styles.runwayCell}>
                          <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>
                            {item.estimatedDaysLeft !== null
                              ? `${item.estimatedDaysLeft} days`
                              : "No 30d draw"}
                          </span>
                          <div className={styles.runwayTrack}>
                            <div
                              className={styles.runwayFill}
                              style={{ width: `${gauge.pct}%`, backgroundColor: gauge.color }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        {item.status === "CRITICAL" ? (
                          <span className={styles.badgeCritical}>Restock Now</span>
                        ) : item.status === "REORDER_SOON" ? (
                          <span className={styles.badgeWarn}>Reorder (&lt;14d)</span>
                        ) : (
                          <span className={styles.badgeHealthy}>Healthy</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
