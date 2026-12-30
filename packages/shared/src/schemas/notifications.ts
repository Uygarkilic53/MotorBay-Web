import { z } from "zod";
import { emptyStringToUndefined, queryBooleanSchema } from "./common.js";

export const notificationQuerySchema = z.object({
  unreadOnly: queryBooleanSchema,
  page: emptyStringToUndefined(z.coerce.number().int().positive().default(1)),
  limit: emptyStringToUndefined(
    z.coerce.number().int().min(1).max(50).default(20),
  ),
});
