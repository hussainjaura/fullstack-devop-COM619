"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.query = query;
exports.transaction = transaction;
/**
 * @module db
 * Shared PostgreSQL access; owns connection pooling and transaction cleanup for backend services.
 */
const pg_1 = require("pg");
// Reuse the pool across development module reloads instead of opening more connections.
const shared = globalThis;
/**
 * Defers connection setup so importing routes during a build needs no database.
 * @returns The shared process-wide pool; initializes it and an error listener on first use.
 * @throws {Error} If DATABASE_URL is missing.
 */
function pool() {
    if (!shared.recipePool) {
        if (!process.env.DATABASE_URL)
            throw new Error("DATABASE_URL must be configured.");
        shared.recipePool = new pg_1.Pool({
            connectionString: process.env.DATABASE_URL,
            max: 10,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
            statement_timeout: 10000
        });
        shared.recipePool.on("error", () => console.error("Unexpected idle database connection error."));
    }
    return shared.recipePool;
}
/**
 * Borrows a pooled connection for a standalone statement.
 * @param sql - SQL with $1, $2, etc. for caller-provided values.
 * @param values - Values bound separately from SQL text.
 * @returns Rows and affected-row metadata; writes may persist immediately.
 * @throws {Error} Rejects on configuration or database failures.
 */
function query(sql, values = []) {
    return pool().query(sql, values);
}
/**
 * Keeps related statements on one connection so they commit or roll back together.
 * @param work - Callback that must use the supplied client for all transaction statements.
 * @returns The callback result after commit; always releases the connection.
 * @throws {Error} Callback/database failures propagate after an attempted rollback.
 */
async function transaction(work) {
    const client = await pool().connect();
    let discard = false;
    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
    }
    catch (error) {
        try {
            await client.query("ROLLBACK");
        }
        catch {
            // The initiating error remains actionable; an uncertain transaction must not re-enter the pool.
            discard = true;
        }
        throw error;
    }
    finally {
        client.release(discard);
    }
}
