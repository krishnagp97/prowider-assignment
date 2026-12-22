"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface LeadItem {
  assignmentId: number;
  leadId: number;
  customerName: string;
  mobileNumber: string;
  city: string;
  serviceCode: string;
  serviceName: string;
  description: string;
  receivedAt: string;
  notificationStatus: "SENT" | "FAILED";
}

interface ProviderDashboardItem {
  id: number;
  code: string;
  name: string;
  email: string;
  isActive: boolean;
  subscriptionStatus: "ACTIVE" | "INACTIVE";
  monthlyLeadQuota: number;
  leadsReceived: number;
  remainingQuota: number;
  servicesOffered: { code: string; name: string }[];
  totalMatchingLeads: number;
  totalPages: number;
  leads: LeadItem[];
}

export default function DashboardPage() {
  const [providers, setProviders] = useState<ProviderDashboardItem[]>([]);
  const [pendingLeadsCount, setPendingLeadsCount] = useState(0);
  const [search, setSearch] = useState("");
  const [serviceFilter, setServiceFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);

  const fetchDashboard = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "5",
      });
      if (search.trim()) params.set("search", search.trim());
      if (serviceFilter) params.set("service", serviceFilter);

      const res = await fetch(`/api/dashboard?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || []);
        setPendingLeadsCount(data.pendingLeadsCount || 0);
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, [page, search, serviceFilter]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const eventSource = new EventSource("/api/events");

    eventSource.onopen = () => setLiveConnected(true);
    eventSource.onmessage = (e) => {
      try {
        const parsed = JSON.parse(e.data);
        if (parsed.type !== "CONNECTED") {
          fetchDashboard();
        }
      } catch {
        // ignore
      }
    };
    eventSource.onerror = () => {
      setLiveConnected(false);
    };

    const pollInterval = setInterval(fetchDashboard, 5000);

    return () => {
      eventSource.close();
      clearInterval(pollInterval);
    };
  }, [fetchDashboard]);

  const totalLeadsDistributed = providers.reduce((sum, p) => sum + p.leadsReceived, 0);
  const activeProvidersCount = providers.filter((p) => p.isActive).length;

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">
              Provider Dashboard
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                liveConnected
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  liveConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              {liveConnected ? "Live SSE" : "Auto-Polling"}
            </span>
          </div>
          <p className="text-sm text-zinc-600 mt-1">
            Real-time lead distribution, monthly quotas, and delivery status across all 8 providers.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/request-service"
            className="px-3.5 py-2 text-sm font-medium bg-zinc-950 text-white rounded-md hover:bg-zinc-800 transition-colors"
          >
            + New Enquiry
          </Link>
          <Link
            href="/test-tools"
            className="px-3.5 py-2 text-sm font-medium bg-white text-zinc-700 border border-zinc-300 rounded-md hover:bg-zinc-50 transition-colors"
          >
            Test Tools
          </Link>
        </div>
      </header>

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-lg border border-zinc-200">
          <p className="text-xs font-medium text-zinc-500">Total Providers</p>
          <p className="text-2xl font-semibold text-zinc-950 mt-1">{providers.length}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-zinc-200">
          <p className="text-xs font-medium text-zinc-500">Active Providers</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1">{activeProvidersCount}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-zinc-200">
          <p className="text-xs font-medium text-zinc-500">Total Lead Assignments</p>
          <p className="text-2xl font-semibold text-zinc-950 mt-1">{totalLeadsDistributed}</p>
        </div>
        <div className="bg-white p-4 rounded-lg border border-zinc-200">
          <p className="text-xs font-medium text-zinc-500">Pending Allocations</p>
          <p
            className={`text-2xl font-semibold mt-1 ${
              pendingLeadsCount > 0 ? "text-amber-600" : "text-zinc-950"
            }`}
          >
            {pendingLeadsCount}
          </p>
        </div>
      </section>

      {/* Search, Filter, Pagination Toolbar */}
      <section className="bg-white p-3.5 rounded-lg border border-zinc-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search customer, mobile, city, or description..."
            className="w-full sm:w-80 px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950"
          />
          <select
            value={serviceFilter}
            onChange={(e) => {
              setServiceFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950"
          >
            <option value="">All Services</option>
            <option value="SERVICE_1">Service 1</option>
            <option value="SERVICE_2">Service 2</option>
            <option value="SERVICE_3">Service 3</option>
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 text-sm">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 border border-zinc-300 rounded-md text-zinc-700 disabled:opacity-40 hover:bg-zinc-50 cursor-pointer"
          >
            Previous
          </button>
          <span className="px-2 text-xs font-medium text-zinc-600">Page {page}</span>
          <button
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 border border-zinc-300 rounded-md text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            Next
          </button>
        </div>
      </section>

      {loading ? (
        <div className="bg-white rounded-lg border border-zinc-200 p-12 text-center text-sm text-zinc-500">
          Loading provider dashboards...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {providers.map((provider) => {
            const quotaPct = Math.min(
              100,
              Math.round((provider.leadsReceived / Math.max(1, provider.monthlyLeadQuota)) * 100)
            );
            return (
              <section
                key={provider.id}
                className="bg-white rounded-lg border border-zinc-200 overflow-hidden flex flex-col"
              >
                <div className="p-4 border-b border-zinc-200 bg-zinc-50/70 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-zinc-950">{provider.name}</h2>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-full border ${
                            provider.isActive
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {provider.isActive ? "Active" : "Inactive"}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {provider.servicesOffered.map((s) => s.name).join(" • ")}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <div className="text-[11px] text-zinc-500">Received</div>
                        <div className="text-sm font-semibold text-zinc-950">
                          {provider.leadsReceived} / {provider.monthlyLeadQuota}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-zinc-500">Remaining</div>
                        <div
                          className={`text-sm font-semibold ${
                            provider.remainingQuota === 0 ? "text-red-600" : "text-emerald-700"
                          }`}
                        >
                          {provider.remainingQuota}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subtle quota progress bar */}
                  <div className="w-full h-1.5 bg-zinc-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        quotaPct >= 100 ? "bg-red-500" : "bg-zinc-900"
                      }`}
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 flex-1">
                  {provider.leads.length === 0 ? (
                    <p className="text-sm text-zinc-400 py-8 text-center">
                      No leads matching current filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100">
                      {provider.leads.map((lead) => (
                        <div key={lead.assignmentId} className="py-3 first:pt-0 last:pb-0 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-zinc-950">{lead.customerName}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 text-[11px] bg-zinc-100 text-zinc-700 rounded font-medium">
                                {lead.serviceName}
                              </span>
                              <span
                                className={`px-2 py-0.5 text-[11px] rounded font-medium ${
                                  lead.notificationStatus === "SENT"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-red-50 text-red-700"
                                }`}
                              >
                                {lead.notificationStatus}
                              </span>
                            </div>
                          </div>
                          <div className="text-xs text-zinc-500 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span className="font-mono">{lead.mobileNumber}</span>
                            <span>{lead.city}</span>
                            <span>{new Date(lead.receivedAt).toLocaleString()}</span>
                          </div>
                          <p className="text-xs text-zinc-700 mt-1.5 line-clamp-2">
                            {lead.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
