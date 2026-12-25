/**
 * Client-side payments configuration.
 *
 * Payments run on our own Razorpay account. This module only exposes the
 * publishable key ID and the environment tag stored on subscription rows.
 * (File name kept so existing imports keep resolving.)
 */

export type StripeEnv = 'sandbox' | 'live';

export const RAZORPAY_KEY_ID = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined;

/**
 * Environment tag written on subscription rows.
 *
 * Production stays 'live' unless the build explicitly says otherwise, so a
 * preview worker can run Razorpay test keys without writing rows that look like
 * real purchases. Set VITE_PAYMENTS_ENV=sandbox on that build only.
 */
export function getStripeEnvironment(): StripeEnv {
  return import.meta.env.VITE_PAYMENTS_ENV === 'sandbox' ? 'sandbox' : 'live';
}

export function getPaymentsEnvironment(): StripeEnv {
  return getStripeEnvironment();
}
