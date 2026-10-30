/**
 * @module errors
 * Expected application failures that the HTTP wrapper translates into client-safe responses.
 */
/**
 * Carries a client-safe failure without exposing internal database or runtime messages.
 * @extends Error
 */
export class ApiError extends Error {
/**
 * Builds a failure for the HTTP wrapper; construction does not send a response.
 * @param status - HTTP failure status.
 * @param code - Stable identifier for clients.
 * @param message - Client-safe explanation.
 * @param headers - Optional response metadata, such as Retry-After.
 * @returns A new ApiError.
 */
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly headers?: Record<string, string>
  ) { super(message); }
}

/**
 * Stops validation before partially accepted data reaches a service.
 * @param message - Client-safe explanation of the invalid field.
 * @returns Never.
 * @throws {ApiError} Always throws a 400 VALIDATION_ERROR.
 */
export function invalid(message: string): never {
  throw new ApiError(400, "VALIDATION_ERROR", message);
}
