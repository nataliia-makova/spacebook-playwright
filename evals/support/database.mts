import { DatabaseSync } from 'node:sqlite';
import { config } from '../../app/server/config.js';

/** Evaluations only read an existing catalogue; never run application DB setup here. */
export function openEvaluationDatabase(file = config.dbPath): DatabaseSync {
  return new DatabaseSync(file, { readOnly: true });
}
