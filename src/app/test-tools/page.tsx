"use client";

import { useCallback, useState } from "react";
import Link from "next/link";

interface ProviderRow {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
  monthlyLeadQuota: number;
  leadsReceived: number;
  subscriptionStatus: string;
}

interface PendingLead {
  id: number;
  customerName: string;
  mobileNumber: string;
  pendingReason: string | null;
  service: { name: string };
}

interface FailedNotification {
  id: number;
  errorMessage: string | null;
  attempts: number;
  leadAssignment: {
    provider: { name: string };
    lead: { id: number; customerName: string };
  };
}

export default function TestToolsPage() {
  const [secret, setSecret] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [pendingLeads, setPendingLeads] = useState<PendingLead[]>([]);
  const [failedNotifications, setFailedNotifications] = useState<FailedNotification[]>([]);
  const [selectedProvider, setSelectedProvider] = useState("PROVIDER_1");
  const [busy, setBusy] = useState(false);
  const [output, setOutput] = useState<string | null>(null);

  const loadState = useCallback(async (authSecret: string) => {
    const res = await fetch("/api/test-tools", {
      headers: { "x-test-tools-secret": authSecret },
      cache: "no-store",
    });
    if (res.status === 401) {
      setUnlocked(false);
      setOutput("Unauthorized: Invalid test tools secret.");
      return false;
    }
    const data = await res.json();
    setProviders(data.providers || []);
    setPendingLeads(data.pendingLeads || []);
    setFailedNotifications(data.failedNotifications || []);
    setUnlocked(true);
    return true;
  }, []);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setOutput(null);
    await loadState(secret);
    setBusy(false);
  }

  async function runAction(payload: Record<string, unknown>) {
    setBusy(true);
    setOutput(null);
    try {
      const res = await fetch("/api/test-tools", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-test-tools-secret": secret,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setOutput(data.message || data.error || JSON.stringify(data));
      await loadState(secret);
    } catch {
      setOutput("Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runRetry(endpoint: string) {
    setBusy(true);
    setOutput(null);
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const data = await res.json();
      setOutput(data.message || data.error);
      await loadState(secret);
    } catch {
      setOutput("Retry request failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!unlocked) {
    return (
      <main className="max-w-md mx-auto px-4 py-16">
        <div className="bg-white rounded-lg border border-zinc-200 p-6 sm:p-8 space-y-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Admin Console
            </p>
            <h1 className="text-xl font-semibold text-zinc-950 mt-1">
              Protected Testing Panel
            </h1>
            <p className="text-sm text-zinc-600 mt-1">
              Enter <code className="text-xs bg-zinc-100 px-1.5 py-0.5 rounded">TEST_TOOLS_SECRET</code>{" "}
              to access concurrency, webhook, and recovery controls.
            </p>
          </div>

          {output && (
            <div className="p-3 text-sm bg-red-50 border border-red-200 text-red-800 rounded-md">
              {output}
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-3">
            <input
              type="password"
              required
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Enter secret key"
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 bg-zinc-950 text-white text-sm font-medium rounded-md hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              {busy ? "Verifying..." : "Unlock Panel"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Admin Console
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 mt-0.5">
            Testing &amp; Recovery Panel
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Simulate simultaneous lead submissions, payment webhooks, and failure recovery.
          </p>
        </div>
        <div className="flex gap-2.5">
          <Link
            href="/dashboard"
            className="px-3.5 py-2 text-sm font-medium bg-white border border-zinc-300 text-zinc-700 rounded-md hover:bg-zinc-50"
          >
            Dashboard
          </Link>
          <Link
            href="/request-service"
            className="px-3.5 py-2 text-sm font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800"
          >
            Enquiry Form
          </Link>
        </div>
      </header>

      {output && (
        <div className="p-3.5 rounded-md bg-zinc-900 text-zinc-50 text-sm font-mono">
          {output}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white p-5 rounded-lg border border-zinc-200 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">
              1. Lead Generation &amp; Concurrency
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Test single, concurrent, and simulated notification-failure enquiries.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() => runAction({ action: "GENERATE_LEADS", count: 1 })}
              className="px-3 py-1.5 text-sm font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
            >
              Generate 1 Lead
            </button>
            <button
              disabled={busy}
              onClick={() => runAction({ action: "GENERATE_LEADS", count: 10 })}
              className="px-3 py-1.5 text-sm font-medium bg-white border border-zinc-300 text-zinc-800 rounded-md hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              10 Simultaneous Leads
            </button>
            <button
              disabled={busy}
              onClick={() => runAction({ action: "GENERATE_LEADS", count: 20 })}
              className="px-3 py-1.5 text-sm font-medium bg-white border border-zinc-300 text-zinc-800 rounded-md hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              20 Simultaneous Leads
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction({
                  action: "GENERATE_LEADS",
                  count: 1,
                  simulateNotificationFailure: true,
                })
              }
              className="px-3 py-1.5 text-sm font-medium bg-amber-50 border border-amber-300 text-amber-900 rounded-md hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
            >
              Simulate Email Failure
            </button>
          </div>
        </section>

        <section className="bg-white p-5 rounded-lg border border-zinc-200 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-zinc-950">
                2. Subscription &amp; Webhooks
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Simulate HMAC-signed callbacks and idempotency checks.
              </p>
            </div>
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              className="px-2.5 py-1.5 text-sm border border-zinc-300 rounded-md bg-white"
            >
              {providers.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={busy}
              onClick={() =>
                runAction({ action: "SIMULATE_WEBHOOK", providerCode: selectedProvider, mode: "SUCCESS" })
              }
              className="px-3 py-1.5 text-sm font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Success Payment
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction({ action: "SIMULATE_WEBHOOK", providerCode: selectedProvider, mode: "FAILED" })
              }
              className="px-3 py-1.5 text-sm font-medium bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              Failed Payment
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction({ action: "SIMULATE_WEBHOOK", providerCode: selectedProvider, mode: "DUPLICATE" })
              }
              className="px-3 py-1.5 text-sm font-medium bg-white border border-zinc-300 text-zinc-800 rounded-md hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              Duplicate Webhook
            </button>
            <button
              disabled={busy}
              onClick={() =>
                runAction({
                  action: "SIMULATE_WEBHOOK",
                  providerCode: selectedProvider,
                  mode: "INVALID_SIGNATURE",
                })
              }
              className="px-3 py-1.5 text-sm font-medium bg-white border border-zinc-300 text-zinc-800 rounded-md hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              Invalid Signature
            </button>
          </div>
        </section>
      </div>

      <section className="bg-white rounded-lg border border-zinc-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200">
          <h2 className="text-base font-semibold text-zinc-950">3. Provider Quotas &amp; Status</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500">
                <th className="py-2.5 px-5">Provider</th>
                <th className="py-2.5 px-5">Status</th>
                <th className="py-2.5 px-5">Received</th>
                <th className="py-2.5 px-5">Quota</th>
                <th className="py-2.5 px-5">Remaining</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {providers.map((p) => (
                <tr key={p.code} className="hover:bg-zinc-50/60">
                  <td className="py-2.5 px-5 font-medium text-zinc-950">{p.name}</td>
                  <td className="py-2.5 px-5">
                    <span
                      className={`px-2 py-0.5 text-[11px] rounded-full font-medium border ${
                        p.isActive
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-red-50 text-red-700 border-red-200"
                      }`}
                    >
                      {p.isActive ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="py-2.5 px-5 font-mono text-xs">{p.leadsReceived}</td>
                  <td className="py-2.5 px-5 font-mono text-xs">{p.monthlyLeadQuota}</td>
                  <td className="py-2.5 px-5 font-mono text-xs font-semibold">
                    {Math.max(0, p.monthlyLeadQuota - p.leadsReceived)}
                  </td>
                  <td className="py-2.5 px-5 text-right">
                    <button
                      disabled={busy}
                      onClick={() =>
                        runAction({ action: "TOGGLE_PROVIDER_ACTIVE", providerCode: p.code })
                      }
                      className="text-xs px-2.5 py-1 border border-zinc-300 rounded-md hover:bg-zinc-100 cursor-pointer"
                    >
                      {p.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white p-5 rounded-lg border border-zinc-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-950">
              4. Pending Allocations ({pendingLeads.length})
            </h2>
            <button
              disabled={busy}
              onClick={() => runRetry("/api/leads/retry-pending")}
              className="px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 cursor-pointer"
            >
              Retry Pending
            </button>
          </div>
          {pendingLeads.length === 0 ? (
            <p className="text-sm text-zinc-400 py-4">No pending lead allocations.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {pendingLeads.map((l) => (
                <li key={l.id} className="p-3 rounded-md border border-amber-200 bg-amber-50/50">
                  <div className="font-medium text-zinc-950">
                    Lead #{l.id} — {l.customerName} ({l.service.name})
                  </div>
                  <div className="text-xs text-amber-800 mt-0.5">{l.pendingReason}</div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-white p-5 rounded-lg border border-zinc-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-950">
              5. Failed Notifications ({failedNotifications.length})
            </h2>
            <button
              disabled={busy}
              onClick={() => runRetry("/api/notifications/retry")}
              className="px-3 py-1.5 text-xs font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 cursor-pointer"
            >
              Retry Notifications
            </button>
          </div>
          {failedNotifications.length === 0 ? (
            <p className="text-sm text-zinc-400 py-4">No failed notifications.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {failedNotifications.map((n) => (
                <li key={n.id} className="p-3 rounded-md border border-red-200 bg-red-50/50">
                  <div className="font-medium text-zinc-950">
                    Lead #{n.leadAssignment.lead.id} &rarr; {n.leadAssignment.provider.name} (Attempts:{" "}
                    {n.attempts})
                  </div>
                  <div className="text-xs text-red-700 mt-0.5">{n.errorMessage}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
