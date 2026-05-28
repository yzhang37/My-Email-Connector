export class ConnectorError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "ConnectorError";
    this.code = options.code || "CONNECTOR_ERROR";
    this.safeDetails = options.safeDetails || {};
    this.cause = options.cause;
  }
}

export function toSafeError(error) {
  if (error instanceof ConnectorError) {
    return {
      code: error.code,
      message: error.message,
      details: error.safeDetails
    };
  }

  return {
    code: "UNEXPECTED_ERROR",
    message: "Unexpected connector error.",
    details: {}
  };
}
