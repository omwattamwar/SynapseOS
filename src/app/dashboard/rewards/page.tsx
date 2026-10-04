"use client"

import { useState, useEffect } from "react"
import { db } from "@/lib/firebase"
import { doc, getDoc, updateDoc, collection, getDocs, query, where, orderBy, addDoc, serverTimestamp } from "firebase/firestore"
import { Gift, Coins, ShieldCheck, History, CheckCircle, AlertTriangle, ArrowRight } from "lucide-react"

export default function RewardsPage() {
  const [profile, setProfile] = useState<any>(null)
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [redeemCode, setRedeemCode] = useState<string | null>(null)
  const [toast, setToast] = useState<{message: string, type: 'success' | 'error'} | null>(null)

  const REWARDS = [
    { id: 'voucher_50', title: '50 CC Voucher', cost: 50, desc: 'Use at campus cafeteria' },
    { id: 'voucher_100', title: '100 CC Voucher', cost: 100, desc: 'Use at campus cafeteria' },
    { id: 'voucher_200', title: '200 CC Voucher', cost: 200, desc: 'Use at campus bookstore' },
    { id: 'voucher_300', title: '300 CC Voucher', cost: 300, desc: 'Use at campus bookstore' },
    { id: 'voucher_500', title: '500 CC Voucher', cost: 500, desc: 'Use for event tickets' },
    { id: 'voucher_1000', title: '1000 CC Voucher', cost: 1000, desc: 'Premium library privileges' },
  ]

  useEffect(() => {
    async function loadData() {
      try {
        const sessionStr = document.cookie.split('; ').find(row => row.startsWith('synapseos-session='))?.split('=')[1];
        const session = sessionStr ? JSON.parse(decodeURIComponent(sessionStr)) : null;
        if (!session?.uid) {
          setLoading(false);
          return;
        }

        const userRef = doc(db, 'profiles', session.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          setProfile({ id: userSnap.id, ...userSnap.data() });
        }

        const qTx = query(
          collection(db, 'transactions'),
          where('userId', '==', session.uid)
        );
        const txSnap = await getDocs(qTx);
        const txs = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        txs.sort((a: any, b: any) => {
          const aTime = a.date?.toMillis?.() || new Date(a.date).getTime();
          const bTime = b.date?.toMillis?.() || new Date(b.date).getTime();
          return bTime - aTime;
        });
        setTransactions(txs);
        
      } catch (e) {
        console.error("Failed to load rewards data", e);
      }
      setLoading(false);
    }
    loadData();
  }, []);

  const handleRedeem = async (reward: typeof REWARDS[0]) => {
    if (!profile) return;
    const currentCoins = profile.campusCoins || 0;
    if (currentCoins < reward.cost) return;

    try {
      const code = Math.random().toString(36).substring(2, 10).toUpperCase();
      const newCoins = currentCoins - reward.cost;

      await updateDoc(doc(db, 'profiles', profile.id), {
        campusCoins: newCoins
      });

      await addDoc(collection(db, 'transactions'), {
        userId: profile.id,
        amount: -reward.cost,
        type: 'spend',
        reason: `Redeemed ${reward.title}`,
        code: code,
        date: serverTimestamp()
      });

      setProfile({ ...profile, campusCoins: newCoins });
      setRedeemCode(code);
      setToast({ message: "Successfully redeemed!", type: 'success' });
      
      // Refresh transactions
        const qTx = query(
          collection(db, 'transactions'),
          where('userId', '==', profile.id)
        );
        const txSnap = await getDocs(qTx);
        const newTxs = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        newTxs.sort((a: any, b: any) => {
          const aTime = a.date?.toMillis?.() || new Date(a.date).getTime();
          const bTime = b.date?.toMillis?.() || new Date(b.date).getTime();
          return bTime - aTime;
        });
        setTransactions(newTxs);
      
    } catch (e: any) {
      setToast({ message: e.message, type: 'error' });
    }
  }

  if (loading) {
    return <div className="text-center py-12">Loading rewards...</div>
  }

  if (!profile) {
    return <div className="text-center py-12">Please log in to view rewards.</div>
  }

  const campusCoins = profile.campusCoins || 0;
  const trustScore = profile.trustScore ?? 70;

  let nextTier = 100;
  if (campusCoins >= 100) nextTier = 200;
  if (campusCoins >= 200) nextTier = 300;
  if (campusCoins >= 300) nextTier = 500;
  if (campusCoins >= 500) nextTier = 1000;
  if (campusCoins >= 1000) nextTier = 2000;

  const progressPercent = Math.min(100, Math.round((campusCoins / nextTier) * 100));

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-3">
          <Gift className="h-8 w-8 text-amber-500" />
          Rewards & Wallet
        </h1>
        <p className="mt-2 text-slate-500 dark:text-slate-400">Earn Campus Coins for valid reports and redeem them for perks.</p>
      </div>

      {toast && (
        <div className={`p-4 rounded-md ${toast.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          {toast.message}
        </div>
      )}

      {redeemCode && (
        <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-6 rounded-xl text-center shadow-sm">
          <CheckCircle className="mx-auto h-12 w-12 text-emerald-500 mb-4" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Reward Redeemed!</h2>
          <p className="text-slate-600 dark:text-slate-400 mb-4">Show this code to the library or cafeteria staff:</p>
          <div className="inline-block bg-white dark:bg-slate-800 px-6 py-3 rounded-lg border-2 border-emerald-500 border-dashed text-2xl font-mono font-bold tracking-widest text-emerald-600 dark:text-emerald-400">
            {redeemCode}
          </div>
          <button onClick={() => setRedeemCode(null)} className="block mx-auto mt-6 text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
            Close
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Balance Card */}
        <div className="md:col-span-2 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-8 text-white shadow-lg relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 opacity-20">
            <Coins className="h-48 w-48" />
          </div>
          <div className="relative z-10">
            <h2 className="text-lg font-medium text-amber-100 mb-1">Current Balance</h2>
            <div className="text-5xl font-extrabold tracking-tight mb-6 flex items-end gap-2">
              {campusCoins} <span className="text-2xl font-medium text-amber-200 mb-1">CC</span>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between text-sm font-medium text-amber-100">
                <span>Progress to {nextTier} CC tier</span>
                <span>{progressPercent}%</span>
              </div>
              <div className="h-2 w-full bg-black/20 rounded-full overflow-hidden">
                <div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
              </div>
            </div>
          </div>
        </div>

        {/* Trust Score Mini */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-center items-center text-center">
          <ShieldCheck className={`h-12 w-12 mb-3 ${trustScore >= 70 ? 'text-emerald-500' : trustScore >= 40 ? 'text-amber-500' : 'text-red-500'}`} />
          <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Trust Score</h3>
          <div className="text-4xl font-bold text-slate-900 dark:text-white mb-2">{trustScore}</div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {trustScore >= 70 ? 'High trust. 1.0x points multiplier.' : trustScore >= 40 ? 'Medium trust. 0.5x points multiplier.' : 'Low trust. 0x points multiplier.'}
          </p>
        </div>
      </div>

      {/* Rewards Catalog */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Available Rewards</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {REWARDS.map(reward => {
            const canAfford = campusCoins >= reward.cost;
            return (
              <div key={reward.id} className={`bg-white dark:bg-slate-800 rounded-xl border p-6 flex flex-col justify-between transition-all ${canAfford ? 'border-amber-200 dark:border-amber-900/50 hover:shadow-md' : 'border-slate-200 dark:border-slate-700 opacity-75'}`}>
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{reward.title}</h3>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-400">
                      {reward.cost} CC
                    </span>
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{reward.desc}</p>
                </div>
                
                <button
                  disabled={!canAfford}
                  onClick={() => handleRedeem(reward)}
                  className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors flex justify-center items-center ${
                    canAfford 
                      ? 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200' 
                      : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed'
                  }`}
                >
                  {canAfford ? 'Redeem Reward' : `Need ${reward.cost - campusCoins} more CC`}
                </button>
              </div>
            )
          })}
        </div>
      </div>

      {/* Transaction History */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6 flex items-center gap-2">
          <History className="h-5 w-5 text-slate-400" />
          Point History
        </h2>
        {transactions.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800">
            <p className="text-slate-500 dark:text-slate-400">No transactions yet.</p>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <ul className="divide-y divide-slate-200 dark:divide-slate-700">
              {transactions.map(tx => {
                const isPositive = tx.amount > 0;
                return (
                  <li key={tx.id} className="p-4 sm:p-6 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className={`flex items-center justify-center h-10 w-10 rounded-full ${isPositive ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-red-100 dark:bg-red-900/30'}`}>
                        {isPositive ? <ArrowRight className="h-5 w-5 text-emerald-600 dark:text-emerald-400 rotate-90" /> : <ArrowRight className="h-5 w-5 text-red-600 dark:text-red-400 -rotate-90" />}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{tx.reason}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tx.date?.toDate ? tx.date.toDate().toLocaleString() : 'Recent'}
                        </p>
                        {tx.code && <p className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-1">Code: {tx.code}</p>}
                      </div>
                    </div>
                    <div className={`text-lg font-bold ${isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {isPositive ? '+' : ''}{tx.amount} CC
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

    </div>
  )
}

