/** Demo constants shared by client screens. */
export const DISPUTE_CATEGORIES = [
  "I don't recognize this",
  "Wrong amount",
  "Cash not received",
  "Merchant dispute",
  "Duplicate charge",
  "Other",
];

export const LP_LEARN_STEPS = [
  {
    title: "Liquidity powers every transfer",
    body: "When someone sends or converts money on Elsewhere, pooled liquidity completes the transaction instantly. As a Liquidity Provider, your capital is pooled per currency and used to serve those corridors.",
  },
  {
    title: "You earn from real usage",
    body: "The pool earns fees from conversions and transfers. After applicable costs and adjustments, earnings are shared pro-rata across providers in the pool. Indicative yields are historical — not guaranteed.",
  },
  {
    title: "This is different from your balance",
    body: "LP capital is not an ordinary account balance. It is committed to the pool, it carries utilization and withdrawal-availability risk, and it can lose value in stress scenarios.",
  },
  {
    title: "Withdrawals respect pool liquidity",
    body: "You can request withdrawal any time. If the pool has free liquidity, it settles immediately. If utilization is high, your request queues until liquidity frees up. You always see where your request stands.",
  },
];

export const SUPPORT_TOPICS = [
  {
    topic: "A transaction looks wrong",
    self: "Open the transaction in Activity, tap \u201cReport a problem\u201d. A dispute case is created with the transaction attached automatically.",
    requires_txn: true,
  },
  {
    topic: "My transfer is taking long",
    self: "Transfers showing \u201cProcessing\u201d or \u201cPending\u201d are with the payment partner. You don't need to retry \u2014 retrying can create a duplicate payment. We reconcile automatically.",
    requires_txn: true,
  },
  {
    topic: "I can't access my account",
    self: "Use \u201cForgot access\u201d on the sign-in screen. Identity verification is required; some capabilities stay limited until risk checks clear.",
    requires_txn: false,
  },
  {
    topic: "Verification needs information",
    self: "Open Profile \u2192 Verification to see exactly what is needed. Most reviews complete within one business day.",
    requires_txn: false,
  },
  {
    topic: "Card lost or compromised",
    self: "Freeze the card immediately from the Cards tab, then request a replacement. Freezing blocks new authorizations instantly.",
    requires_txn: false,
  },
];
