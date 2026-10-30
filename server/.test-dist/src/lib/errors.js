"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiError = void 0;
exports.invalid = invalid;
/**
 * @module errors
 * Expected application failures that the HTTP wrapper translates into client-safe responses.
 */
/**
 * Carries a client-safe failure without exposing internal database or runtime messages.
 * @extends Error
 */
class ApiError extends Error {
    status;
    code;
    headers;
    /**
     * Builds a failure for the HTTP wrapper; construction does not send a response.
     * @param status - HTTP failure status.
     * @param code - Stable identifier for clients.
     * @param message - Client-safe explanation.
     * @param headers - Optional response metadata, such as Retry-After.
     * @returns A new ApiError.
     */
    constructor(status, code, message, headers) {
        super(message);
        this.status = status;
        this.code = code;
        this.headers = headers;
    }
}
exports.ApiError = ApiError;
/**
 * Stops validation before partially accepted data reaches a service.
 * @param message - Client-safe explanation of the invalid field.
 * @returns Never.
 * @throws {ApiError} Always throws a 400 VALIDATION_ERROR.
 */
function invalid(message) {
    throw new ApiError(400, "VALIDATION_ERROR", message);
}
