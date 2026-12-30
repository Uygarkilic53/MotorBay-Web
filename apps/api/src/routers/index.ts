import { Router } from "express";
import { docsRouter } from "../docs/index.js";
import { globalApiRateLimiter } from "../middlewares/index.js";
import { adminRouter } from "../modules/admin/index.js";
import { aiRouter } from "../modules/ai/index.js";
import { authRouter } from "../modules/auth/index.js";
import { catalogRouter } from "../modules/catalog/index.js";
import { dealersRouter } from "../modules/dealers/index.js";
import { listingsRouter } from "../modules/listings/index.js";
import { notificationsRouter } from "../modules/notifications/index.js";
import { paymentsRouter } from "../modules/payments/index.js";
import { usersRouter } from "../modules/users/index.js";
import { healthRouter } from "./health.router.js";

export const apiRouter = Router();

apiRouter.use(globalApiRateLimiter);

apiRouter.use("/", docsRouter);
apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/users", usersRouter);
apiRouter.use("/dealers", dealersRouter);
apiRouter.use("/catalog", catalogRouter);
apiRouter.use("/listings", listingsRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/payments", paymentsRouter);
apiRouter.use("/ai", aiRouter);
