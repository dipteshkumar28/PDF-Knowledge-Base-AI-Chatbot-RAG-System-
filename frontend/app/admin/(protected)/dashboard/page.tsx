"use client";

import { useEffect, useState } from "react";
import { FileText, MessagesSquare, HelpCircle } from "lucide-react";
import { getDashboardStats } from "@/lib/api";
import type { DashboardStats } from "@/lib/types";
import { StatCard } from "@/components/admin/StatCard";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const statusVariant: Record<string, "success" | "warning" | "destructive" | "outline"> = {
  completed: "success",
  processing: "warning",
  pending: "outline",
  failed: "destructive",
  empty: "destructive",
};

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getDashboardStats()
      .then((res) => setStats(res.data))
      .catch(() => setError("Could not load dashboard data."));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <h1 className="font-display text-2xl font-semibold text-ink-950">Dashboard</h1>
      <p className="mt-1 text-sm text-ink-700/70">An overview of your knowledge base and chat activity.</p>

      {error && <p className="mt-6 text-sm text-red-600">{error}</p>}

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Uploaded PDFs" value={stats?.totalUploadedPdfs ?? "—"} icon={FileText} accent="amber" />
        <StatCard
          label="Chat Sessions"
          value={stats?.totalChatSessions ?? "—"}
          icon={MessagesSquare}
          accent="teal"
        />
        <StatCard
          label="Questions Asked"
          value={stats?.totalQuestionsAsked ?? "—"}
          icon={HelpCircle}
          accent="amber"
        />
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Recently uploaded documents</CardTitle>
        </CardHeader>
        <CardContent>
          {!stats ? (
            <p className="text-sm text-ink-700/60">Loading…</p>
          ) : stats.recentUploadedDocuments.length === 0 ? (
            <p className="text-sm text-ink-700/60">No documents uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-ink-900/5">
              {stats.recentUploadedDocuments.map((doc) => (
                <li key={doc._id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-ink-900">{doc.originalName}</p>
                    <p className="text-xs text-ink-700/50">
                      {new Date(doc.uploadDate).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={statusVariant[doc.processingStatus] || "outline"}>
                    {doc.processingStatus}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
