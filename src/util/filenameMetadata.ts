// derive metadata fields from a filename
import path from "node:path";

/**
 * Derives the templating-friendly `filename`/`basename`/`ext` fields from
 * `original_filename` (the file's path relative to the staging directory,
 * set independently by each Downloader/Filer) - computed once, here, so
 * nothing that produces a staged file has to repeat this logic itself.
 *
 * `filename` is `original_filename` with any directory components stripped,
 * unless `metadata` already sets its own `filename` explicitly (e.g.
 * ytdlp.ts overriding it with a human-readable title while
 * `original_filename` keeps the actual on-disk name) - that override always
 * wins. `basename`/`ext` are then derived from *that* effective `filename`
 * (not from `original_filename` directly), so all three stay consistent
 * with whichever name templates actually see. `ext` has no leading dot
 * (`"mp4"`, not `".mp4"`), and is `""` for a file with no extension.
 */
export function withDerivedFilenameFields(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const originalFilename = metadata.original_filename;
  if (typeof originalFilename !== "string") return metadata;

  const explicitFilename = metadata.filename;
  const filename =
    typeof explicitFilename === "string"
      ? explicitFilename
      : path.basename(originalFilename);
  const dirname = path.dirname(originalFilename);
  const ext = path.extname(filename);
  const basename = ext ? filename.slice(0, -ext.length) : filename;

  return {
    ...metadata,
    filename,
    dirname,
    basename,
    ext: ext.replace(/^\./, ""),
  };
}
