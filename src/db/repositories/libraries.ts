// libraries table
import type { Knex } from "knex";
import type { FilerChainEntry, LibraryRow, MetadataFieldSchema } from "../types.ts";
import {
  extractInsertedId,
  parseJsonColumn,
  serializeJsonColumn,
} from "../json.ts";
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
  "name",
  "target_base",
  "created_at",
  "updated_at",
]);

/** Fields the `search` query language may reference for a libraries listing - the allowlist compileSearchQuery validates against, never derived from client input. */
const SEARCH_FIELDS: FieldMap = {
  name: { column: "name", type: "string" },
  target_base: { column: "target_base", type: "string" },
  path_template: { column: "path_template", type: "string" },
  created_at: { column: "created_at", type: "date" },
  updated_at: { column: "updated_at", type: "date" },
};

interface LibraryRowRaw extends Omit<
  LibraryRow,
  "metadata_schema" | "filer_chain"
> {
  metadata_schema: unknown;
  filer_chain: unknown;
}

function hydrate(row: LibraryRowRaw): LibraryRow {
  return {
    ...row,
    metadata_schema: parseJsonColumn<MetadataFieldSchema[]>(
      row.metadata_schema,
      [],
    ),
    filer_chain: parseJsonColumn<FilerChainEntry[]>(row.filer_chain, []),
  };
}

export interface CreateLibraryInput {
  name: string;
  target_base: string;
  metadata_schema: MetadataFieldSchema[];
  path_template: string;
  filer_chain: FilerChainEntry[];
}

export function librariesRepository(knex: Knex) {
  return {
    async create(input: CreateLibraryInput): Promise<LibraryRow> {
      const inserted = await knex<LibraryRowRaw>("libraries").insert(
        {
          name: input.name,
          target_base: input.target_base,
          metadata_schema: serializeJsonColumn(input.metadata_schema),
          path_template: input.path_template,
          filer_chain: serializeJsonColumn(input.filer_chain),
        },
        "id",
      );
      const id = extractInsertedId(inserted);
      const created = await knex<LibraryRowRaw>("libraries").where({ id }).first();
      if (!created) throw new Error("failed to load library after insert");
      return hydrate(created);
    },

    async update(
      name: string,
      input: CreateLibraryInput,
    ): Promise<LibraryRow | undefined> {
      const count = await knex<LibraryRowRaw>("libraries")
        .where({ name })
        .update({
          name: input.name,
          target_base: input.target_base,
          metadata_schema: serializeJsonColumn(input.metadata_schema),
          path_template: input.path_template,
          filer_chain: serializeJsonColumn(input.filer_chain),
          updated_at: knex.fn.now(),
        });
      if (count === 0) return undefined;
      return this.findByName(input.name);
    },

    async findByName(name: string): Promise<LibraryRow | undefined> {
      const row = await knex<LibraryRowRaw>("libraries").where({ name }).first();
      return row ? hydrate(row) : undefined;
    },

    async findById(id: number): Promise<LibraryRow | undefined> {
      const row = await knex<LibraryRowRaw>("libraries").where({ id }).first();
      return row ? hydrate(row) : undefined;
    },

    async list(
      options: ListPageOptions & { search?: string },
    ): Promise<ListPage<LibraryRow>> {
      let query = knex<LibraryRowRaw>("libraries");
      if (options.since) query = query.where("updated_at", ">=", options.since);
      if (options.search) {
        const ast = parseSearchQuery(options.search);
        query = query.where(compileSearchQuery(ast, SEARCH_FIELDS, knex));
      }
      query = applySort(query, options.sort, SORTABLE_COLUMNS, "name", "asc");
      const { rows, total } = await paginate(query, options);
      return { rows: rows.map(hydrate), total };
    },

    async deleteByName(name: string): Promise<boolean> {
      const count = await knex<LibraryRowRaw>("libraries").where({ name }).delete();
      return count > 0;
    },
  };
}

export type LibrariesRepository = ReturnType<typeof librariesRepository>;
