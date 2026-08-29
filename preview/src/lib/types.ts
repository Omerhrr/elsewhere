/**
 * Elsewhere domain types — mirrors Master Plan §96 (Mobile ↔ Backend Contract).
 * The client consumes conceptual resources only; ledger internals stay abstract.
 */

export type TxType =
  | "send"
  | "receive"
  | "convert"
  | "card"
  | "deposit"
  | "withdraw"
  | "refund"
  | "merchant"
  | "lp_deposit"
  | "lp_withdraw"
  | "lp_earn";

export type TxStatus =
  | "processing"
  | "pending"
  | "completed"
  | "failed"
  | "unknown"
  | "held";

export interface TimelineStep {
  label: string;
  state: "done" | "active" | "queued" | "failed";
  at?: number;
  note?: string;
}

export interface FxDetail {
  fromCurrency: string;
  toCurrency: string;
  rate: number;
  sourceAmount: number; // minor
  destAmount: number; // minor
}

export interface Transaction {
  id: string;
  idempotencyKey: string;
  type: TxType;
  status: TxStatus;
  amount: number; // minor, in `currency` (positive)
  currency: string;
  fee: number; // minor, in `currency`
  counterparty: string;
  counterpartyDetail?: string;
  direction: "in" | "out";
  createdAt: number;
  completedAt?: number;
  reference: string;
  note?: string;
  fx?: FxDetail;
  timeline: TimelineStep[];
  /** card id when this is a card transaction */
  cardId?: string;
  /** merchant category when applicable */
  category?: string;
  /** original card txn this refund/dispute links to (§29: corrections are new events) */
  linkedTxnId?: string;
  /** funding account currency when spending cross-currency (§35) */
  fundingCurrency?: string;
  failureReason?: string;
  /* scheduler fields — the tick sweep reconciles from these (prototype-only) */
  resolveAt?: number;
  plannedOutcome?: TxStatus;
  resolved?: boolean;
  /** seeded historical demo entry */
  isSeed?: boolean;
}

export interface Account {
  id: string;
  currency: string;
  available: number; // minor
  held: number; // minor
  pending: number; // minor
  status: "active" | "restricted" | "coming_soon";
}

export type RecipientKind = "elsewhere" | "bank" | "mobile_money" | "card";

export interface Recipient {
  id: string;
  name: string;
  kind: RecipientKind;
  currency: string;
  detail: string; // "NGN bank account •••• 8291"
  last4: string;
  bank?: string;
  verified: boolean;
  createdAt: number;
  avatarHue: number;
}

export interface Quote {
  id: string;
  from: string;
  to: string;
  rate: number;
  sourceAmount: number; // minor
  destAmount: number; // minor
  fee: number; // minor, in source currency
  createdAt: number;
  expiresAt: number;
  locked: boolean;
}

export type CardStatus =
  | "ordered"
  | "prepared"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "active"
  | "frozen"
  | "terminated";

export interface Card {
  id: string;
  label: string;
  kind: "virtual" | "physical";
  last4: string;
  expiry: string;
  cvv: string;
  status: CardStatus;
  currency: string;
  frozen: boolean;
  createdAt: number;
  shipping?: { courier: string; eta: number; steps: TimelineStep[] };
  controls: {
    online: boolean;
    atm: boolean;
    contactless: boolean;
    international: boolean;
    monthlyLimit: number; // minor
  };
  walletAdded: boolean;
}

export interface Dispute {
  id: string;
  txnId: string;
  category: string;
  description: string;
  status: "open" | "investigating" | "resolved";
  createdAt: number;
  updates: { at: number; text: string }[];
}

export type LPPoolStatus = "open" | "at_capacity" | "unavailable";

export interface LPPool {
  id: string;
  currency: string;
  name: string;
  utilization: number; // 0..1
  tvl: number; // minor (display)
  indicativeYield: number; // 0..1, historical/indicative only (§54)
  status: LPPoolStatus;
  genesisShare: number; // 0..1 portion of pool liquidity from Genesis (abstracted)
}

export interface LPPosition {
  id: string;
  poolId: string;
  currency: string;
  principal: number; // minor
  earned: number; // minor, realized
  unrealized: number; // minor, estimated
  status: "active";
  createdAt: number;
  lastAccrualAt: number;
}

export interface LPTransaction {
  id: string;
  positionId: string;
  type: "deposit" | "withdraw_request" | "withdraw_executed" | "earning";
  amount: number; // minor
  status: "completed" | "pending" | "queued";
  createdAt: number;
  note?: string;
  /** when withdrawal is queued behind available liquidity (§56) */
  eta?: number;
}

export type NotificationCategory =
  | "money"
  | "security"
  | "cards"
  | "payments"
  | "lp"
  | "account"
  | "system";

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
  txnId?: string;
  /** lock-screen-safe: omits amounts when true */
  sensitive?: boolean;
}

export interface Device {
  id: string;
  name: string;
  platform: string;
  lastActive: number;
  location: string;
  trusted: boolean;
  current: boolean;
}

export type CaseStatus = "open" | "investigating" | "awaiting_user" | "resolved";

export interface SupportCase {
  id: string;
  subject: string;
  category: string;
  status: CaseStatus;
  createdAt: number;
  txnId?: string;
  updates: { at: number; text: string; by: string }[];
}

export interface PasskeyAuth {
  passcodeSet: boolean;
  biometrics: boolean;
}

export type VerificationState =
  | "not_started"
  | "in_progress"
  | "verified"
  | "needs_info"
  | "rejected";

export type HomeState =
  | "new_user"
  | "normal"
  | "restricted"
  | "incident"
  | "zero_balance";

export type LimitKind =
  | "daily_send"
  | "monthly"
  | "card"
  | "atm"
  | "conversion";

export interface Limit {
  kind: LimitKind;
  label: string;
  used: number; // minor USD-equivalent
  cap: number; // minor
  currency: string;
  resets: string;
}

/** One line of the "machine underneath" trace (§98) — desktop panel shows this. */
export interface EngineTrace {
  id: string;
  at: number;
  stage: string; // Identity, Risk, FX, Liquidity, Money Engine, Ledger, Routing, Partner, Settlement, Reconciliation
  detail: string;
  txnId?: string;
  kind: "info" | "ok" | "warn" | "hold";
}

export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  country: string;
  countryFlag: string;
  createdAt: number;
  verification: VerificationState;
  kycTier: number;
}

export interface AppState {
  /* lifecycle */
  onboarded: boolean;
  profile: Profile | null;
  auth: PasskeyAuth;
  /* balances */
  accounts: Account[];
  /* money history */
  transactions: Transaction[];
  quotes: Quote[];
  recipients: Recipient[];
  /* cards */
  cards: Card[];
  disputes: Dispute[];
  /* LP */
  lpOnboarded: boolean;
  lpPositions: LPPosition[];
  lpTransactions: LPTransaction[];
  /* comms */
  notifications: AppNotification[];
  notifPrefs: Record<NotificationCategory, { push: boolean; email: boolean; sms: boolean }>;
  devices: Device[];
  supportCases: SupportCase[];
  limits: Limit[];
  /* telemetry for desktop panel */
  engineTrace: EngineTrace[];
  /* demo controls */
  incidentMode: boolean;
  restrictedMode: boolean;
}
