// Database row types
export type Role = "user" | "admin";

export interface UserRow {
  id: number;
  github_id: string;
  github_login: string;
  display_name: string | null;
  avatar_url: string | null;
  role: Role;
  created_at: string;
  updated_at: string;
}

export interface AccessTokenRow {
  id: number;
  user_id: number;
  label: string;
  token_hash: string;
  token_prefix: string;
  created_at: string;
  last_used_at: string | null;
}

export interface MetadataFieldSchema {
  key: string;
  type: "string" | "number" | "boolean";
  required: boolean;
}

export interface FilerChainEntry {
  type: string;
  config: Record<string, unknown> | null;
}

export interface LibraryRow {
  id: number;
  name: string;
  target_base: string;
  metadata_schema: MetadataFieldSchema[];
  path_template: string;
  /** Ordered list of Filers to try, in order - see docs/libraries-and-plugins.md#filers. */
  filer_chain: FilerChainEntry[];
  created_at: string;
  updated_at: string;
}

export type DownloadStatus =
  "pending" | "running" | "filing" | "complete" | "failed";

export interface DownloadProgressData {
  percent?: number;
  bytes_downloaded?: number;
  total_bytes?: number;
  message?: string;
  /** Opaque downloader-defined resume state - see DownloadProgress in src/downloaders/types.ts. */
  disposition?: unknown;
  /** Per-download override of the Downloader's static resumable flag - see DownloadProgress in src/downloaders/types.ts. */
  resumable?: boolean;
}

export interface DownloadRow {
  id: number;
  handle: string;
  library_id: number;
  requested_by: number | null;
  source_url: string;
  metadata: Record<string, unknown>;
  status: DownloadStatus;
  progress: DownloadProgressData | null;
  downloader_type: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface DownloadFileRow {
  id: number;
  download_id: number;
  relative_path: string;
  size_bytes: number | null;
  created_at: string;
}

export interface ConfigRow {
  key: string;
  value: unknown;
  updated_at: string;
}
