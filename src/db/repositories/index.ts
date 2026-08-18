// export barrel
import type { Knex } from "knex";
import { usersRepository } from "./users.ts";
import { accessTokensRepository } from "./accessTokens.ts";
import { librariesRepository } from "./libraries.ts";
import { downloadsRepository } from "./downloads.ts";
import { downloadFilesRepository } from "./downloadFiles.ts";
import { configRepository } from "./config.ts";

export function buildRepositories(knex: Knex) {
  return {
    users: usersRepository(knex),
    accessTokens: accessTokensRepository(knex),
    libraries: librariesRepository(knex),
    downloads: downloadsRepository(knex),
    downloadFiles: downloadFilesRepository(knex),
    config: configRepository(knex),
  };
}

export type Repositories = ReturnType<typeof buildRepositories>;
