// apply metadata to a path template
import path from "node:path";
import { toFilename } from "../util/toFilename.ts";

export class UnsafePathError extends Error {
  constructor(message: string) {
    super(message);
  }
}

/**
 * Sanitizes a single metadata value for use as a path segment. Reuses
 * `toFilename`'s targeted substitutions - the same "forbidden character ->
 * readable look-alike" mapping used for yt-dlp title-derived filenames -
 * for path separators, Windows-reserved characters, and control characters,
 * so a value like "Foo: Bar?" becomes a readable "Foo  -Bar？" instead of a
 * lossy "Foo_ Bar_". `toFilename` does not defend against traversal on its
 * own (it leaves literal ".." untouched, since a bare filename has no
 * concept of "segment"), so that part remains this function's own job on
 * top: a leading run of dots is replaced (blocks both hidden-file and
 * traversal tricks), and an all-whitespace/empty result falls back to a
 * safe non-empty placeholder rather than collapsing the segment away.
 */
export function sanitizePathSegment(value: string): string {
  const substituted = toFilename(value);
  const trimmed = substituted.replace(/^\.+/, "_").trim();
  return trimmed.length > 0 ? trimmed : "_";
}

/**
 * Fields whose value is itself expected to carry real directory structure
 * (e.g. `original_filename`/`dirname` for a multi-file torrent's
 * "Season 1/episode.mkv" - see withDerivedFilenameFields) rather than a
 * single opaque name. A `{field}` substitution for one of these splits the
 * value on `/`/`\` first and sanitizes **each piece independently** as its
 * own path segment before rejoining with a real separator, producing actual
 * nested directories. Every other field is sanitized as a single opaque
 * segment (see sanitizePathSegment) - a `/` inside e.g. `{artist}` becomes
 * a readable look-alike character, not real path structure, since nothing
 * about an arbitrary metadata field promises its value is a *path*.
 */
const PATH_PRESERVING_FIELDS = new Set(["original_filename", "dirname"]);

/** Splits on both / and \ (a value could originate from either convention) and sanitizes each resulting piece as its own segment, so real subdirectory structure survives instead of collapsing into one opaque filename. */
function sanitizePathPreservingValue(value: string): string {
  return value.split(/[/\\]/).map(sanitizePathSegment).join("/");
}

function stringifyMetadataValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/**
 * Substitutes {field} tokens in a path template from metadata, sanitizing
 * each substituted value as an individual path segment (so a value can never
 * inject extra "/" or ".." structure), then verifies the final relative path
 * cannot escape a base directory before returning it.
 */
export function resolveLibraryPath(
  pathTemplate: string,
  metadata: Record<string, unknown>,
): string {
  const substituted = pathTemplate.replaceAll(
    /\{([a-zA-Z0-9_]+)\}/g,
    (_match, key: string) => {
      const raw = stringifyMetadataValue(metadata[key]);
      return PATH_PRESERVING_FIELDS.has(key)
        ? sanitizePathPreservingValue(raw)
        : sanitizePathSegment(raw);
    },
  );

  const normalized = path.normalize(substituted).replace(/^(\.\.[/\\])+/, "");
  const posixLike = normalized.split(path.sep).join("/");

  const fakeRoot = "/__library_root__";
  const resolved = path.posix.resolve(fakeRoot, posixLike);
  if (resolved !== fakeRoot && !resolved.startsWith(`${fakeRoot}/`)) {
    throw new UnsafePathError(
      `resolved path escapes library root: ${pathTemplate}`,
    );
  }

  const relative = resolved.slice(fakeRoot.length + 1);
  if (relative.length === 0) {
    throw new UnsafePathError(`resolved path is empty: ${pathTemplate}`);
  }
  return relative;
}
