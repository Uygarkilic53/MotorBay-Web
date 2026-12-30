import { Router } from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "./openapi.js";

export const docsRouter = Router();

const swaggerCsp = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:"],
    },
  },
});

docsRouter.get("/docs.json", (_req, res) => {
  res.status(200).json(openApiDocument);
});

docsRouter.use(
  "/docs",
  swaggerCsp,
  swaggerUi.serve,
  swaggerUi.setup(openApiDocument, {
    customSiteTitle: "MotorBay API Docs",
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: "list",
    },
  }),
);
