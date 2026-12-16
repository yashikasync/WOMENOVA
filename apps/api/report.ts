import { createStore } from './store.ts';
import { settlements } from './rules.ts';

const store=await createStore({url:process.env.DATABASE_URL,path:process.env.LOCAL_DB_PATH??'.data/postgres',seedDemo:false,readOnly:true});
try {
  const totals=await store.read(s=>s.orders.map(settlements).reduce((totals,row)=>({
    orders:totals.orders+1,collected:totals.collected+row.collected,refunded:totals.refunded+row.refunded,
    feeReserve:totals.feeReserve+row.feeReserve,recognized:totals.recognized+row.recognized,shgAllocation:totals.shgAllocation+row.shgAllocation,
  }),{orders:0,collected:0,refunded:0,feeReserve:0,recognized:0,shgAllocation:0}));
  console.log(JSON.stringify({currency:'INR',moneyUnit:'paise',...totals},null,2));
} finally {await store.close()}
