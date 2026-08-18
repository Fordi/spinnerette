// downloads table
import type { Knex } from "knex";
import type {
  DownloadProgressData,
  DownloadRow,
  DownloadStatus,
} from "../types.ts";
import { parseJsonColumn, serializeJsonColumn } from "../json.ts";
import {
  applySort,
  paginate,
  type ListPage,
  type ListPageOptions,
} from "./listPage.ts";
import { parseSearchQuery } from "../../util/searchQuery/parser.ts";
import {
  compileSearchQuery,
  type FieldMap,
} from "../../util/searchQuery/compile.ts";

const SORTABLE_COLUMNS = new Set([
  "handle",
  "status",
  "source_url",
  "created_at",
  "updated_at",
  "started_at",
  "completed_at",
]);

/** Fields the `search` query language may reference for a downloads listing - the allowlist compileSearchQuery validates against, never derived from client input. */
const SEARCH_FIELDS: FieldMap = {
  handle: { column: "handle", type: "string" },
  status: {
    column: "status",
    type: "enum",
    values: ["pending", "running", "filing", "complete", "failed"],
  },
  source_url: { column: "source_url", type: "string" },
  downloader_type: { column: "downloader_type", type: "string" },
  requested_by: { column: "requested_by", type: "number" },
  created_at: { column: "created_at", type: "date" },
  updated_at: { column: "updated_at", type: "date" },
  started_at: { column: "started_at", type: "date" },
  completed_at: { column: "completed_at", type: "date" },
};

interface DownloadRowRaw extends Omit<DownloadRow, "metadata" | "progress"> {
  metadata: unknown;
  progress: unknown;
}

function hydrate(row: DownloadRowRaw): DownloadRow {
  return {
    ...row,
    metadata: parseJsonColumn<Record<string, unknown>>(row.metadata, {}),
    progress: parseJsonColumn<DownloadProgressData | null>(row.progress, null),
  };
}

export interface CreateDownloadInput {
  handle: string;
  library_id: number;
  requested_by: number | null;
  source_url: string;
  metadata: Record<string, unknown>;
}

export interface ListDownloadsFilter extends ListPageOptions {
  status?: DownloadStatus;
  library_name?: string;
  requested_by?: number;
  /** A search-query DSL expression (see src/util/searchQuery) filtered against SEARCH_FIELDS. Throws SearchQuerySyntaxError/SearchQueryCompileError on malformed input - callers (the route) turn that into a 400. */
  search?: string;
}

export function downloadsRepository(knex: Knex) {
  return {
    async create(input: CreateDownloadInput): Promise<DownloadRow> {
      const [id] = await knex<DownloadRowRaw>("downloads").insert({
        handle: input.handle,
        library_id: input.library_id,
        requested_by: input.requested_by,
        source_url: input.source_url,
        metadata: serializeJsonColumn(input.metadata),
        status: "pending",
      });
      const created = await knex<DownloadRowRaw>("downloads").where({ id }).first();
      if (!created) throw new Error("failed to load download after insert");
      return hydrate(created);
    },

    async findByHandle(handle: string): Promise<DownloadRow | undefined> {
      const row = await knex<DownloadRowRaw>("downloads").where({ handle }).first();
      return row ? hydrate(row) : undefined;
    },

    /** Every download not yet in a terminal state - used by the startup recovery sweep to find rows orphaned by a server restart. Unpaged: this is an operational sweep, not a user-facing listing. */
    async listNonTerminal(): Promise<DownloadRow[]> {
      const rows = await knex<DownloadRowRaw>("downloads").whereIn("status", [
        "pending",
        "running",
        "filing",
      ]);
      return rows.map(hydrate);
    },

    /**
     * Counts non-terminal (`pending`/`running`/`filing`) downloads for a
     * single library - used to guard `DELETE /libraries/:name`: a library
     * with anything still in flight against it must not be deleted (the DB
     * would cascade-delete that row out from under the runner mid-write),
     * but one where everything settled (`complete`/`failed`) is safe to
     * delete along with its now-inert download history.
     */
    async countNonTerminalForLibrary(libraryId: number): Promise<number> {
      const result = await knex<DownloadRowRaw>("downloads")
        .where({ library_id: libraryId })
        .whereIn("status", ["pending", "running", "filing"])
        .count<{ count: string | number }[]>({ count: "*" });
      return Number(result[0]?.count ?? 0);
    },

    async list(filter: ListDownloadsFilter): Promise<ListPage<DownloadRow>> {
      let query = knex<DownloadRowRaw>("downloads");
      if (filter.status) query = query.where({ status: filter.status });
      if (filter.requested_by !== undefined)
        query = query.where({ requested_by: filter.requested_by });
      if (filter.since) query = query.where("updated_at", ">=", filter.since);
      if (filter.library_name) {
        query = query.whereIn(
          "library_id",
          knex("libraries").select("id").where({ name: filter.library_name }),
        );
      }
      if (filter.search) {
        const ast = parseSearchQuery(filter.search);
        query = query.where(compileSearchQuery(ast, SEARCH_FIELDS, knex));
      }
      query = applySort(query, filter.sort, SORTABLE_COLUMNS, "created_at", "desc");
      const { rows, total } = await paginate(query, filter);
      return { rows: rows.map(hydrate), total };
    },

    async updateStatus(
      handle: string,
      status: DownloadStatus,
      extra: Partial<{
        downloader_type: string;
        error: string | null;
        started_at: boolean;
        completed_at: boolean;
      }> = {},
    ): Promise<void> {
      const patch: Record<string, unknown> = { status, updated_at: knex.fn.now() };
      if (extra.downloader_type !== undefined)
        patch.downloader_type = extra.downloader_type;
      if (extra.error !== undefined) patch.error = extra.error;
      if (extra.started_at) patch.started_at = knex.fn.now();
      if (extra.completed_at) patch.completed_at = knex.fn.now();
      await knex<DownloadRowRaw>("downloads").where({ handle }).update(patch);
    },

    async updateProgress(
      handle: string,
      progress: DownloadProgressData,
    ): Promise<void> {
      await knex<DownloadRowRaw>("downloads")
        .where({ handle })
        .update({
          progress: serializeJsonColumn(progress),
          updated_at: knex.fn.now(),
        });
    },

    /**
     * Deletes a download row (its download_files cascade with it), but only
     * once it's reached a terminal status - deleting a still-running
     * download out from under the runner would leave it writing status/
     * progress updates to a row that no longer exists. Returns "deleted",
     * "not_found", or "not_terminal" so the route can produce the right
     * response for each.
     */
    async deleteByHandle(
      handle: string,
    ): Promise<"deleted" | "not_found" | "not_terminal"> {
      const row = await knex<DownloadRowRaw>("downloads").where({ handle }).first();
      if (!row) return "not_found";
      if (row.status !== "complete" && row.status !== "failed")
        return "not_terminal";
      await knex<DownloadRowRaw>("downloads").where({ handle }).delete();
      return "deleted";
    },

    /**
     * Bulk-deletes every `complete` download whose completed_at is older
     * than `olderThan` - used by the periodic retention sweep (see
     * downloads/retention.ts). Deliberately scoped to `complete` only, not
     * `failed`: a failed row's `error` is diagnostic information an admin
     * may still want to see, and (per deleteByHandle's own comment) a
     * resumable failure's staging dir is kept around in case a retry wants
     * it - neither of those considerations apply to a download that already
     * finished successfully. Returns the number of rows deleted.
     */
    async deleteCompletedOlderThan(olderThan: Date): Promise<number> {
      return knex<DownloadRowRaw>("downloads")
        .where({ status: "complete" })
        .where("completed_at", "<", olderThan)
        .delete();
    },
  };
}

export type DownloadsRepository = ReturnType<typeof downloadsRepository>;
