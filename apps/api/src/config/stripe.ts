import Stripe from "stripe";
import { AppError } from "../middlewares/error-handler.js";
import { env } from "./env.js";

let stripeClient: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(env.STRIPE_SECRET_KEY);
}

export function getStripeClient(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(
      "Stripe is not configured. Set STRIPE_SECRET_KEY in .env.",
      503,
      "STRIPE_NOT_CONFIGURED",
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }

  return stripeClient;
}
