"use client";

import { useEffect, useState } from "react";
import {
  clearRecentJobs,
  type RecentJob,
  readRecentJobs,
  RECENT_JOBS_EVENT,
} from "@/lib/recent-jobs";

export function useRecentJobs() {
  const [jobs, setJobs] = useState<RecentJob[]>([]);

  useEffect(() => {
    function sync() {
      setJobs(readRecentJobs());
    }

    sync();
    window.addEventListener(RECENT_JOBS_EVENT, sync as EventListener);
    return () => window.removeEventListener(RECENT_JOBS_EVENT, sync as EventListener);
  }, []);

  return {
    clear: clearRecentJobs,
    jobs,
  };
}
