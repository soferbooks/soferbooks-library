/**
 * expo-sqlite for the tests: a real SQLite (Node's own, with FTS5), its files kept in memory and known to the
 * expo-file-system mock by a marker, so deleting or moving the "file" does the same to the database.
 */
const FS = require('./expo-file-system');
const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const dbs = {};         // marker -> DatabaseSync
let made = 0;

/** Put a database made by `fill(db)` at a path (as an unzip would) and return its marker */
export function _makeDb(path, fill) {
  const db = new DatabaseSync(':memory:');
  fill(db);
  const marker = `sqlite:${++made}`;
  dbs[marker] = db;
  if (path) { FS.writeAsStringAsync(path, marker); }
  return marker;
}

class Database {
  constructor(db) { this.db = db; }
  async getAllAsync(sql, params = []) { return this.db.prepare(sql).all(...params).map(r => ({ ...r })); }
  async getFirstAsync(sql, params = []) { const r = this.db.prepare(sql).get(...params); return r ? { ...r } : null; }
  async runAsync(sql, params = []) {
    const r = this.db.prepare(sql).run(...params);
    return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
  }
  async execAsync(sql) { this.db.exec(sql); }
  async withTransactionAsync(fn) {
    this.db.exec('BEGIN');
    try { await fn(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  async closeAsync() {}
}

export const openDatabaseAsync = jest.fn(async (name, options, directory = '') => {
  const path = `${directory}${name}`;
  const info = await FS.getInfoAsync(path);
  if (!info.exists) { return new Database(dbs[_makeDb(path, () => {})]); }
  const marker = await FS.readAsStringAsync(path);
  if (!dbs[marker]) { throw new Error('file is not a database'); }
  return new Database(dbs[marker]);
});
