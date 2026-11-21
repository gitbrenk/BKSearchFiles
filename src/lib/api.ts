import { HttpError } from "./errors";

/** Converts any thrown error into a JSON error response. */
export function errorResponse(err: unknown, context: string): Response {
  if (err instanceof HttpError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error(`[${context}]`, err);
  return Response.json({ error: "Something went wrong. Check the server log." }, { status: 500 });
}
