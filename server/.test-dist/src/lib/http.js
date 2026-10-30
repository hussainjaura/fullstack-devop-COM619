"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_BODY_BYTES = void 0;
exports.json = json;
exports.assertSameOrigin = assertSameOrigin;
exports.readJson = readJson;
exports.endpoint = endpoint;
/**
 * @module http
 * Route boundary for origin checks, bounded JSON parsing, and consistent error responses.
 */
const node_crypto_1 = require("node:crypto");
const errors_1 = require("./errors");
exports.MAX_BODY_BYTES = 64 * 1024;
/**
 * Stops shared caches retaining API responses, including private account data.
 * @param data - JSON-serializable payload.
 * @param status - HTTP status, defaulting to success.
 * @returns A new JSON response marked no-store.
 * @throws {TypeError} If the payload/status cannot form a JSON response.
 */
function json(data, status = 200) {
    return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
/**
 * Rejects foreign browser writes because browsers attach session cookies automatically.
 * @param request - Request with method and origin metadata.
 * @returns Nothing if permitted; all write clients must send the configured Origin.
 * @throws {ApiError} 403 for missing or foreign origins on writes; Error for missing/invalid APP_URL.
 */
function assertSameOrigin(request) {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method))
        return;
    if (request.headers.get("sec-fetch-site") === "cross-site") {
        throw new errors_1.ApiError(403, "INVALID_ORIGIN", "Cross-site requests are not allowed.");
    }
    const origin = request.headers.get("origin");
    const expected = process.env.APP_URL;
    if (!expected)
        throw new Error("APP_URL must be configured.");
    if (!origin || origin !== new URL(expected).origin) {
        throw new errors_1.ApiError(403, "INVALID_ORIGIN", "Request origin is not allowed.");
    }
}
/**
 * Bounds memory use while consuming untrusted JSON; field validation remains the caller's job.
 * @param request - Request with a JSON content type and unread body.
 * @returns A parsed value after consuming the stream.
 * @throws {ApiError} 415, 413, or 400 for media type, size, or JSON failures; stream errors propagate.
 */
async function readJson(request) {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        throw new errors_1.ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Use Content-Type: application/json.");
    }
    if (Number(request.headers.get("content-length")) > exports.MAX_BODY_BYTES) {
        throw new errors_1.ApiError(413, "PAYLOAD_TOO_LARGE", "JSON body must not exceed 64 KiB.");
    }
    const reader = request.body?.getReader();
    if (!reader)
        throw new errors_1.ApiError(400, "INVALID_JSON", "A JSON body is required.");
    // Count actual bytes too: Content-Length can be absent or inaccurate.
    const chunks = [];
    let size = 0;
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done)
                break;
            size += value.byteLength;
            if (size > exports.MAX_BODY_BYTES) {
                await reader.cancel();
                throw new errors_1.ApiError(413, "PAYLOAD_TOO_LARGE", "JSON body must not exceed 64 KiB.");
            }
            chunks.push(value);
        }
    }
    finally {
        reader.releaseLock();
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    }
    catch {
        throw new errors_1.ApiError(400, "INVALID_JSON", "Request body is not valid JSON.");
    }
}
/**
 * Applies the common origin policy, request tracing, and client-safe error boundary.
 * @param handler - Async route implementation whose failures become HTTP responses.
 * @returns A wrapped handler; sanitizes and logs unexpected failures.
 */
function endpoint(handler) {
    /**
     * Keeps internal exception details out of a failed request's response.
     * @param request - Incoming HTTP request.
     * @param context - Framework route context, forwarded unchanged.
     * @returns The handler response or structured error; adds headers and may log failures.
     */
    return async (request, context) => {
        const requestId = (0, node_crypto_1.randomUUID)();
        try {
            assertSameOrigin(request);
            const response = await handler(request, context);
            response.headers.set("X-Request-Id", requestId);
            response.headers.set("Cache-Control", "no-store");
            return response;
        }
        catch (error) {
            const known = error instanceof errors_1.ApiError;
            if (!known) {
                // Avoid logging request bodies, SQL parameters, credentials, or driver messages.
                console.error(JSON.stringify({ requestId, event: "request_failed", errorType: error instanceof Error ? error.name : "UnknownError" }));
            }
            return Response.json({ error: {
                    code: known ? error.code : "INTERNAL_ERROR",
                    message: known ? error.message : "An unexpected error occurred.",
                    requestId
                } }, {
                status: known ? error.status : 500,
                headers: { "Cache-Control": "no-store", "X-Request-Id": requestId, ...(known ? error.headers : {}) }
            });
        }
    };
}
