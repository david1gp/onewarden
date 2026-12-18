import { type Context } from "hono"
import * as v from "valibot"
import { type Result } from "#result"
import { requestValidationParse } from "./requestValidationParse.js"

export function requestHeaderParse<const TSchema extends v.GenericSchema>(
  context: Context,
  schema: TSchema,
): Result<v.InferOutput<TSchema>> {
  return requestValidationParse("requestHeaderParse", context.req.header(), schema)
}
