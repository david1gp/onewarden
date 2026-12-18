import { type Context } from "hono"
import * as v from "valibot"
import { type Result } from "#result"
import { requestValidationParse } from "./requestValidationParse.js"

export function requestPathParse<const TSchema extends v.GenericSchema>(
  context: Context,
  schema: TSchema,
): Result<v.InferOutput<TSchema>> {
  return requestValidationParse("requestPathParse", context.req.param(), schema)
}
