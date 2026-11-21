import { assertSameOrigin, errorResponse, readJson } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { openFile } from "@/lib/opener";
import type { OpenRequest } from "@/lib/types";

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const body = await readJson(request);
    if (typeof body !== "object" || body === null) {
      throw new HttpError(400, "Request body must be a JSON object.");
    }
    await openFile(body as OpenRequest);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "POST /api/open");
  }
}
