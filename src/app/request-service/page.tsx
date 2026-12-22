"use client";

import { useState } from "react";
import Link from "next/link";

export default function RequestServicePage() {
  const [customerName, setCustomerName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [city, setCity] = useState("");
  const [serviceCode, setServiceCode] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    type: "success" | "error";
    message: string;
    details?: string[];
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          mobileNumber,
          city,
          serviceCode,
          description,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setResult({
          type: "error",
          message: data.error || "Failed to submit enquiry.",
        });
      } else {
        setResult({
          type: "success",
          message: `${data.message} (Lead #${data.leadId}, Status: ${data.status})`,
          details: data.assignedProviders?.length
            ? [`Assigned to: ${data.assignedProviders.join(", ")}`]
            : data.pendingReason
              ? [`Reason: ${data.pendingReason}`]
              : undefined,
        });
        setCustomerName("");
        setMobileNumber("");
        setCity("");
        setServiceCode("");
        setDescription("");
      }
    } catch {
      setResult({
        type: "error",
        message: "Network error while submitting enquiry.",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            Customer Intake
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 mt-1">
            Request a Service
          </h1>
          <p className="text-sm text-zinc-600 mt-1">
            Submit your requirement and we will automatically route it to 3 eligible providers.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-zinc-600 hover:text-zinc-950 whitespace-nowrap"
        >
          View Dashboard &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-lg border border-zinc-200 p-6 sm:p-8">
        {result && (
          <div
            role="alert"
            className={`mb-6 p-4 rounded-md border text-sm ${
              result.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-red-50 border-red-200 text-red-900"
            }`}
          >
            <p className="font-medium">{result.message}</p>
            {result.details?.map((d, idx) => (
              <p key={idx} className="mt-1 text-xs opacity-85">
                {d}
              </p>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                Customer Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Rahul Sharma"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                Mobile Number <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                placeholder="9999999999"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:border-zinc-950"
              />
              <p className="text-xs text-zinc-500 mt-1">
                One enquiry per mobile number per service.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                City <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Mumbai"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-800 mb-1.5">
                Service Type <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={serviceCode}
                onChange={(e) => setServiceCode(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:border-zinc-950"
              >
                <option value="">Select a service</option>
                <option value="SERVICE_1">Service 1</option>
                <option value="SERVICE_2">Service 2</option>
                <option value="SERVICE_3">Service 3</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-zinc-800 mb-1.5">
              Description of the Requirement <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what you need..."
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-md focus:outline-none focus:ring-2 focus:ring-zinc-950 focus:border-zinc-950"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-zinc-100">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto px-5 py-2.5 bg-zinc-950 hover:bg-zinc-800 disabled:bg-zinc-400 text-white text-sm font-medium rounded-md transition-colors cursor-pointer"
            >
              {loading ? "Submitting & Distributing..." : "Submit Enquiry"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
