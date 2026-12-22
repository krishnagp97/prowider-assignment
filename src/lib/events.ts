import { EventEmitter } from "events";

export interface DashboardEvent {
  type: "LEAD_CREATED" | "LEAD_ALLOCATED" | "PAYMENT_UPDATED" | "NOTIFICATION_RETRIED" | "PROVIDER_UPDATED";
  timestamp: string;
  payload?: Record<string, unknown>;
}

const globalForEvents = globalThis as unknown as {
  dashboardEmitter: EventEmitter | undefined;
};

export const dashboardEmitter =
  globalForEvents.dashboardEmitter ?? new EventEmitter();

dashboardEmitter.setMaxListeners(100);

if (process.env.NODE_ENV !== "production") {
  globalForEvents.dashboardEmitter = dashboardEmitter;
}

export function emitDashboardEvent(event: Omit<DashboardEvent, "timestamp">) {
  dashboardEmitter.emit("update", {
    ...event,
    timestamp: new Date().toISOString(),
  } satisfies DashboardEvent);
}
