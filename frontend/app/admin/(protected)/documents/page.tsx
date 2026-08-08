"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, RefreshCw, Trash2 } from "lucide-react";
import { listDocuments, deleteDocument, reprocessDocument, ApiRequestError } from "@/lib/api";
import type { DocumentRecord } from "@/lib/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UploadDialog } from "@/components/admin/UploadDialog";

const statusVariant: Record<string, "success" | "warning" | "destructive" | "outline"> = {
  completed: "success",
  processing: "warning",
  pending: "outline",
  failed: "destructive",
  empty: "destructive",
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback((query = "") => {
    setLoading(true);
    setError(null);
    listDocuments(query)
      .then((res) => setDocuments(res.data))
      .catch((err) => setError(err instanceof ApiRequestError ? err.message : "Failed to load documents."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-refresh while any document is still processing, so status badges update live.
  useEffect(() => {
    const hasPending = documents.some((d) => d.processingStatus === "processing" || d.processingStatus === "pending");
    if (!hasPending) return;
    const interval = setInterval(() => load(search), 4000);
    return () => clearInterval(interval);
  }, [documents, load, search]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    load(search);
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this document and its vectors from the knowledge base?")) return;
    setBusyId(id);
    try {
      await deleteDocument(id);
      setDocuments((prev) => prev.filter((d) => d._id !== id));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to delete document.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReprocess(id: string) {
    setBusyId(id);
    try {
      const res = await reprocessDocument(id);
      setDocuments((prev) => prev.map((d) => (d._id === id ? res.data : d)));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to reprocess document.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-8 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink-950">Knowledge Base</h1>
          <p className="mt-1 text-sm text-ink-700/70">Upload, search, and manage the source PDFs.</p>
        </div>
        <UploadDialog onUploaded={() => load(search)} />
      </div>

      <form onSubmit={handleSearch} className="relative mt-6 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-700/40" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search documents…"
          className="pl-9"
        />
      </form>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>{documents.length} document{documents.length === 1 ? "" : "s"}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <p className="p-5 text-sm text-ink-700/60">Loading…</p>
          ) : documents.length === 0 ? (
            <p className="p-5 text-sm text-ink-700/60">
              No documents yet. Upload a PDF to build your knowledge base.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink-900/10 text-left text-xs uppercase tracking-wide text-ink-700/50">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Size</th>
                  <th className="px-5 py-3 font-medium">Pages / Chunks</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Uploaded</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-900/5">
                {documents.map((doc) => (
                  <tr key={doc._id}>
                    <td className="max-w-xs truncate px-5 py-3 font-medium text-ink-900">
                      {doc.originalName}
                    </td>
                    <td className="px-5 py-3 text-ink-700/70">{formatBytes(doc.fileSizeBytes)}</td>
                    <td className="px-5 py-3 font-mono text-xs text-ink-700/70">
                      {doc.pageCount || "—"} / {doc.chunkCount || "—"}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={statusVariant[doc.processingStatus] || "outline"}>
                        {doc.processingStatus}
                      </Badge>
                      {doc.processingError && (
                        <p className="mt-1 max-w-[14rem] text-xs text-red-600">{doc.processingError}</p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-ink-700/70">
                      {new Date(doc.uploadDate).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busyId === doc._id}
                          onClick={() => handleReprocess(doc._id)}
                          title="Reprocess"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={busyId === doc._id}
                          onClick={() => handleDelete(doc._id)}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
