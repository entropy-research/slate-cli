/**
 * Custom exception for LLM-related errors
 */
export class LLMException extends Error {
  public readonly statusCode: number;
  public readonly message: string;

  constructor(statusCode: number, message: string) {
    super(`Error ${statusCode}: ${message}`);
    this.statusCode = statusCode;
    this.message = message;
    this.name = 'LLMException';

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, LLMException);
    }
  }
}