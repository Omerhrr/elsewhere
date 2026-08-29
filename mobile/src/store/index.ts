/** Pinia stores: auth + live data. All financial state is server-authoritative (§73). */
import { defineStore } from 'pinia'
import { api, clearToken, token, setToken, Me, Account, Txn, Card, Notif, Recipient, Case, Dispute, Pool, LPPosition, LPTransaction } from '../services/api'

export const useAuth = defineStore('auth', {
  state: () => ({
    authed: !!token(),
    obDone: token().length > 0, // returning users skip straight in
  }),
  actions: {
    signIn(t: string) {
      setToken(t)
      this.authed = true
    },
    completeOnboarding() {
      this.obDone = true
    },
    signOut() {
      clearToken()
      this.authed = false
      this.obDone = false
      useData().reset()
    },
  },
})

interface DataState {
  me: Me | null
  accounts: Account[]
  txns: Txn[]
  cards: Card[]
  notifs: Notif[]
  recipients: Recipient[]
  cases: Case[]
  disputes: Dispute[]
  pools: Pool[]
  lpPositions: LPPosition[]
  lpTxns: LPTransaction[]
  loading: boolean
}

export const useData = defineStore('data', {
  state: (): DataState => ({
    me: null,
    accounts: [],
    txns: [],
    cards: [],
    notifs: [],
    recipients: [],
    cases: [],
    disputes: [],
    pools: [],
    lpPositions: [],
    lpTxns: [],
    loading: true,
  }),
  actions: {
    reset() {
      this.$patch({ me: null, accounts: [], txns: [], cards: [], notifs: [], recipients: [], cases: [], disputes: [], pools: [], lpPositions: [], lpTxns: [], loading: true })
    },
    async refresh() {
      if (!token()) return
      try {
        const [me, accounts, txns, cards, notifs, recipients, cases, disputes, pools, lp, lpt] = await Promise.all([
          api.me(), api.accounts(), api.txns(), api.cards(), api.notifications(),
          api.recipients(), api.cases(), api.disputes(), api.pools(), api.lpPositions(), api.lpTxns(),
        ])
        this.$patch({
          me, accounts: accounts.accounts, txns: txns.transactions, cards: cards.cards,
          notifs: notifs.notifications, recipients: recipients.recipients, cases: cases.cases,
          disputes: disputes.disputes, pools: pools.pools, lpPositions: lp.positions, lpTxns: lpt.transactions, loading: false,
        })
      } catch {
        this.loading = false
      }
    },
  },
})

export const useUi = defineStore('ui', {
  state: () => ({ tab: 'home' }),
  actions: {
    setTab(t: string) {
      this.tab = t
    },
  },
})
