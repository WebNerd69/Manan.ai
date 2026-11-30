export class AppError extends Error {
  constructor(readonly code: string, message: string, readonly status = 500, readonly details?: Record<string, unknown>) {
    super(message);
    this.name = "AppError";
  }
}

export class ValidationError extends AppError {
  constructor(message: string) { super("VALIDATION_ERROR", message, 400); this.name = "ValidationError"; }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") { super("NOT_FOUND", message, 404); this.name = "NotFoundError"; }
}

export class ConflictError extends AppError {
  constructor(message = "The item changed. Refresh and try again.") { super("VERSION_CONFLICT", message, 409); this.name = "ConflictError"; }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") { super("UNAUTHORIZED", message, 401); this.name = "UnauthorizedError"; }
}
