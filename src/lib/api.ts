import { HttpError } from "./errors";

/** Converts any thrown error into a JSON error response. */
export function errorResponse(err: unknown, context: string): Response {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error(`[${context}]`, err);
  return Response.json({ error: "Something went wrong. Check the server log." }, { status: 500 });
}

/**
 * Rejects requests that didn't come from this app's own page.
 *
 * Any website open in the browser can send requests to 127.0.0.1. Requiring a
 * JSON content type forces a CORS preflight for cross-site requests (which
 * this server never approves), and the Origin / Sec-Fetch-Site headers that
 * browsers attach are checked as a second layer.
 */
export function assertSameOrigin(request: Request): void {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Content-Type must be application/json.");
  }
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new HttpError(403, "Requests from other websites are not allowed.");
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      /* malformed: rejected below */
    }
    if (originHost !== host) {
      throw new HttpError(403, "Requests from other websites are not allowed.");
    }
  }
}

/** Parses a JSON body, turning malformed JSON into a 400. */
export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}
