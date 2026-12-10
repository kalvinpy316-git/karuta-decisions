/** What electron/updater.cjs reports. */
export interface UpdateState {
  supported: boolean;
  reason: string | null;
  repo: string | null;
  version: string;
  status: "idle" | "checking" | "uptodate" | "available" | "needs-full" | "downloading" | "installing" | "ready" | "error";
  latest: { version: string; notes: string; publishedAt: string | null } | null;
  progress: number;
  error: string | null;
  checkedAt: number | null;
  releaseUrl: string | null;
}
