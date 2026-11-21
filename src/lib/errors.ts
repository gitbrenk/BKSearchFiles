/** An error with an HTTP status code, safe to show to the user. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function errorCode(err: unknown): string | undefined {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code: unknown }).code)
    : undefined;
}

/** True for errors meaning "you can't open this" rather than "this is broken". */
export function isAccessError(err: unknown): boolean {
  const code = errorCode(err);
  return code === "EACCES" || code === "EPERM" || code === "EBUSY";
}
