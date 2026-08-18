import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { withDerivedFilenameFields } from "../../../src/util/filenameMetadata.ts";

describe("filenameMetadata", () => {
  it("derives filename, basename, and ext from original_filename", () => {
    const result = withDerivedFilenameFields({ original_filename: "movie.mp4" });
    assert.equal(result.filename, "movie.mp4");
    assert.equal(result.basename, "movie");
    assert.equal(result.ext, "mp4");
  });

  it("strips directory components from original_filename for filename/basename/ext", () => {
    const result = withDerivedFilenameFields({
      original_filename: "Show/Season 1/episode.mkv",
    });
    assert.equal(result.filename, "episode.mkv");
    assert.equal(result.basename, "episode");
    assert.equal(result.ext, "mkv");
  });

  it("a file with no extension gets an empty ext, and basename equals filename", () => {
    const result = withDerivedFilenameFields({ original_filename: "README" });
    assert.equal(result.filename, "README");
    assert.equal(result.basename, "README");
    assert.equal(result.ext, "");
  });

  it("an explicitly-set filename in metadata wins over the derived one, and basename/ext are derived from it instead", () => {
    const result = withDerivedFilenameFields({
      original_filename: "abc123.mp4",
      filename: "My Movie Title.mp4",
    });
    assert.equal(result.filename, "My Movie Title.mp4");
    assert.equal(result.basename, "My Movie Title");
    assert.equal(result.ext, "mp4");
  });

  it("leaves other metadata fields untouched", () => {
    const result = withDerivedFilenameFields({
      original_filename: "a.txt",
      artist: "Foo",
      track: 3,
    });
    assert.equal(result.artist, "Foo");
    assert.equal(result.track, 3);
  });

  it("is a no-op when original_filename is absent or not a string", () => {
    assert.deepEqual(withDerivedFilenameFields({}), {});
    assert.deepEqual(withDerivedFilenameFields({ artist: "Foo" }), {
      artist: "Foo",
    });
  });
});
