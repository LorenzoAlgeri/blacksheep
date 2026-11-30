/**
 * Shared "work in progress" state read by the status island (F9) and the
 * live favicon (F10). A tiny external store for useSyncExternalStore:
 * newsletter send, XLSX export, scanner offline queue.
 */
import { useSyncExternalStore } from "react";

export type JobStatus = "running" | "done" | "error";

export interface Job {
  id: string;
  label: string;
  detail?: string;
  status: JobStatus;
}

type Listener = () => void;

let jobs: Job[] = [];
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

export const jobStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot(): Job[] {
    return jobs;
  },
  start(job: { id: string; label: string; detail?: string }) {
    const next: Job = { ...job, status: "running" };
    jobs = jobs.some((j) => j.id === job.id)
      ? jobs.map((j) => (j.id === job.id ? next : j))
      : [...jobs, next];
    emit();
  },
  update(id: string, patch: Partial<Omit<Job, "id">>) {
    jobs = jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
    emit();
  },
  finish(id: string, patch: { status: Exclude<JobStatus, "running">; detail?: string }) {
    jobs = jobs.map((j) => (j.id === id ? { ...j, ...patch } : j));
    emit();
  },
  remove(id: string) {
    jobs = jobs.filter((j) => j.id !== id);
    emit();
  },
  isBusy() {
    return jobs.some((j) => j.status === "running");
  },
  reset() {
    jobs = [];
    emit();
  },
};

const EMPTY: Job[] = [];

export function useJobs(): Job[] {
  return useSyncExternalStore(jobStore.subscribe, jobStore.getSnapshot, () => EMPTY);
}
