// table for individual files within a download
import type { Knex } from "knex";
import type { DownloadFileRow } from "../types.ts";

export function downloadFilesRepository(knex: Knex) {
  return {
    async createMany(
      downloadId: number,
      files: Array<{ relative_path: string; size_bytes?: number }>,
    ): Promise<void> {
      if (files.length === 0) return;
      await knex<DownloadFileRow>("download_files").insert(
        files.map((f) => ({
          download_id: downloadId,
          relative_path: f.relative_path,
          size_bytes: f.size_bytes ?? null,
        })),
      );
    },

    async listForDownload(downloadId: number): Promise<DownloadFileRow[]> {
      return knex<DownloadFileRow>("download_files")
        .where({ download_id: downloadId })
        .orderBy("relative_path", "asc");
    },
  };
}

export type DownloadFilesRepository = ReturnType<typeof downloadFilesRepository>;
