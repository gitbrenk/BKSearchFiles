import { assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { rememberOpenable } from "@/lib/opener";
import { searchFolder } from "@/lib/search";
import type { SearchRequest } from "@/lib/types";

function parseBody(body: unknown): SearchRequest {
  if (typeof body !== "object" || body === null) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  const b = body as Record<string, unknown>;
  if (typeof b.folder !== "string" || b.folder.trim() === "") {
    throw new HttpError(400, "Choose a folder to search.");
  }
  if (typeof b.query !== "string" || b.query === "") {
    throw new HttpError(400, "Enter some text to search for.");
  }
  if (b.caseSensitive !== undefined && typeof b.caseSensitive !== "boolean") {
    throw new HttpError(400, "caseSensitive must be true or false.");
  }
  if (
    b.extensions !== undefined &&
    !(Array.isArray(b.extensions) && b.extensions.every((e) => typeof e === "string"))
  ) {
    throw new HttpError(400, "extensions must be a list of strings.");
  }
  return {
    folder: b.folder,
    query: b.query,
    caseSensitive: b.caseSensitive as boolean | undefined,
    extensions: b.extensions as string[] | undefined,
  };
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const result = await searchFolder(parseBody(await readJson(request)), request.signal);
    rememberOpenable(result.matches.map((m) => m.path));
    return Response.json(result);
  } catch (err) {
    return errorResponse(err, "POST /api/search");
  }
}
