import { errorResponse } from "@/lib/api";
import { listFolders, listStartLocations } from "@/lib/folders";

export async function GET(request: Request): Promise<Response> {
  // Read the request before the try block: with Cache Components, accessing
  // request data during the build throws a signal that Next.js must receive
  // to mark this route as request-time. Catching it would break that.
  const p = new URL(request.url).searchParams.get("path");
  try {
    const listing = p && p.trim() !== "" ? await listFolders(p) : await listStartLocations();
    return Response.json(listing);
  } catch (err) {
    return errorResponse(err, "GET /api/folders");
  }
}
