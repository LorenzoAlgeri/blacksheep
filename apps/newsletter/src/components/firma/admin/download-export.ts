/**
 * Export download that reports its progress: a plain `<a download>` gives
 * no completion signal, so the file is fetched as a blob while the job
 * store (F9 island, F10 favicon) shows it as running.
 */
import { jobStore } from "../job-store";

export function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const star = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      // fall through to the plain filename
    }
  }
  const plain = header.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1] : fallback;
}

interface DownloadOptions {
  href: string;
  jobId: string;
  label: string;
  fallbackName: string;
  fetchImpl?: typeof fetch;
}

export type DownloadResult = { ok: true; filename: string } | { ok: false; error: string };

export async function downloadExport({
  href,
  jobId,
  label,
  fallbackName,
  fetchImpl = fetch,
}: DownloadOptions): Promise<DownloadResult> {
  jobStore.start({ id: jobId, label, detail: "in preparazione" });
  try {
    const response = await fetchImpl(href);
    if (!response.ok) {
      jobStore.finish(jobId, { status: "error", detail: "non riuscito" });
      return { ok: false, error: `Export non riuscito (${response.status}).` };
    }
    const blob = await response.blob();
    const filename = filenameFromDisposition(
      response.headers.get("Content-Disposition"),
      fallbackName,
    );
    if (typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    jobStore.finish(jobId, { status: "done", detail: "scaricato" });
    return { ok: true, filename };
  } catch {
    jobStore.finish(jobId, { status: "error", detail: "errore di rete" });
    return { ok: false, error: "Errore di rete durante l'export." };
  }
}
