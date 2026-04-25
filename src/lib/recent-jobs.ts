"use client";

export type RecentJob = {
  createdAt: string;
  href: string;
  id: string;
  inputLabel: string;
  outputLabel: string;
  size: number;
  tool: string;
};

export const RECENT_JOBS_STORAGE_KEY = "lenieky-recent-jobs";
export const RECENT_JOBS_EVENT = "lenieky-recent-jobs-updated";
const MAX_RECENT_JOBS = 12;

function canUseStorage() {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

function createJobId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function readRecentJobs() {
  if (!canUseStorage()) {
    return [] as RecentJob[];
  }

  try {
    const raw = localStorage.getItem(RECENT_JOBS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as RecentJob[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [] as RecentJob[];
  }
}

export function recordRecentJob(job: Omit<RecentJob, "createdAt" | "id">) {
  if (!canUseStorage()) {
    return;
  }

  const nextJob: RecentJob = {
    ...job,
    createdAt: new Date().toISOString(),
    id: createJobId(),
  };

  const current = readRecentJobs().filter(
    (entry) =>
      !(
        entry.tool === nextJob.tool &&
        entry.outputLabel === nextJob.outputLabel &&
        entry.inputLabel === nextJob.inputLabel
      ),
  );
  const next = [nextJob, ...current].slice(0, MAX_RECENT_JOBS);

  localStorage.setItem(RECENT_JOBS_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(RECENT_JOBS_EVENT));
}

export function clearRecentJobs() {
  if (!canUseStorage()) {
    return;
  }

  localStorage.removeItem(RECENT_JOBS_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(RECENT_JOBS_EVENT));
}
