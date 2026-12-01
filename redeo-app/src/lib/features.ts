/**
 * Launch feature flags.
 * WALLET_ENABLED: driver wallet / top-up / commission UI. Kept off for the launch
 * (free phase, no commission, no money held by the platform). The code and DB tables
 * stay in place so it can be switched on later after legal clarification.
 */
export const WALLET_ENABLED = false;
