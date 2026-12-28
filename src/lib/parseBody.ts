import type { z } from "zod";

type ParsedBody<T> =
  | { data: T; error?: undefined }
  | { data?: undefined; error: Response };

/**
 * Read a JSON body and check it against a zod schema.
 *
 * Every route that puts request values into a MongoDB query must go through
 * this. Without it, a client could send an object such as {"$ne": null} where
 * we expect text, and MongoDB would run it as a query operator.
 */
export async function parseBody<S extends z.ZodTypeAny>(
  request: Request,
  schema: S
): Promise<ParsedBody<z.infer<S>>> {
  const body: unknown = await request.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (result.success) return { data: result.data };
  return {
    error: Response.json(
      {
        success: false,
        message: result.error.issues[0]?.message ?? "Invalid request",
      },
      { status: 400 }
    ),
  };
}
