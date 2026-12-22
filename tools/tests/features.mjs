// Three features on their own, on real Walmart sales the app never saw. Usage: ENGINE=… node t_features.mjs <data> <seed>
import { loadStore, pickProducts, LIMITS, SUPPLIERS, mulberry } from './sim.mjs'; const { Engine } = await import(process.env.ENGINE);
const [dir,seed='2015']=process.argv.slice(2);const sum=a=>a.reduce((x,y)=>x+y,0);const O={tp:0,fp:0,fn:0,tn:0},O2={tp:0,fp:0,fn:0,tn:0};let band=[0,0],bandY=[0,0],lead=[],flow=[0,0];
for(const st of ['CA_1','CA_2','CA_3','CA_4','TX_1','TX_2','TX_3','WI_1','WI_2','WI_3'])for(const y of [2014,2015]){const d=loadStore(dir,st),pk=pickProducts(d,y,40,+seed).picked,m0=(y-2-d.y0)*12,r=mulberry(y*7+st.charCodeAt(3)*13+st.charCodeAt(0)+ +seed);
 const ws=Engine.blankWorkspace();Object.assign(ws.settings,{orderCost:20,holdRate:25,lastMonth:12});ws.suppliers=SUPPLIERS.map(s=>({...s}));const days=pk.map(()=>20+Math.floor(r()*430));
 // stock on 1 January = exactly what the shop really sold in the next D days, so the truth is known
 const stock=pk.map((it,i)=>{let left=days[i],t=0;for(let m=m0+24;left>0;m++){const v=it.m[m]??it.m[m-12]??0;t+=v*Math.min(1,left/30.4);left-=30.4;}return Math.round(t);});
 ws.products=pk.map((it,i)=>{const price=it.price[y-1]||it.price[y-2];return{id:'p'+i,name:it.id,supplierId:SUPPLIERS[i%3].id,profileId:'flat',sales:it.m.slice(m0+12,m0+24),older:it.m.slice(m0,m0+12),cost:Math.round(price*55)/100,price,onHand:stock[i],onOrder:0,sl:95,altSuppliers:[],fcHist:[]};});
 const res=Engine.compute(Engine.sanitize(ws,LIMITS).ws);
 res.rows.forEach((x,i)=>{const lim=Math.max(120,x.overLimit||0),flag=x.decision==='OVER',truth=days[i]>lim;const k=flag?(truth?'tp':'fp'):(truth?'fn':'tn');O[k]++;if(Math.abs(days[i]-lim)/lim>.25)O2[k]++;});
 const real=[...Array(12).keys()].map(m=>sum(pk.map(it=>it.m[m0+24+m]||0)));real.forEach((a,m)=>{bandY[1]++;if(a>=res.dash.fcLo[m]&&a<=res.dash.fcHi[m])bandY[0]++;});
 const paid=sum(res.cashFlow.lines.map(l=>l.total));flow[1]++;if(Math.abs(paid-res.dash.orderValue)<.01)flow[0]++;
 // learned delivery time: supplier says 14 days, really takes another number; after 6 received orders
 for(let q=0;q<10;q++){const trueL=6+Math.floor(r()*30),w=Engine.blankWorkspace();w.suppliers=[{id:'s',name:'S',lt:14,ltv:2,moq:0,pack:1}];w.products=[{...ws.products[q],supplierId:'s'}];w.orders=[...Array(6).keys()].map(k=>{const L=Math.max(1,Math.round(trueL*(1+(r()-.5)*.5))),t0=Date.UTC(y,k*2,3);return{id:'o'+k,supplierId:'s',supplierName:'S',status:'received',sentAt:new Date(t0).toISOString().slice(0,10),receivedAt:new Date(t0+L*864e5).toISOString().slice(0,10),lines:[{productId:w.products[0].id,name:'x',qty:5,cost:1}]};});
  const l=Engine.compute(Engine.sanitize(w,LIMITS).ws).dash.learn.leads[0];if(l)lead.push([Math.abs(l.learned-trueL),Math.abs(14-trueL),trueL]);}}
const S=o=>{const n=o.tp+o.fp+o.fn+o.tn;return `right ${(100*(o.tp+o.tn)/n).toFixed(1)}% | flagged really too much ${(100*o.tp/(o.tp+o.fp)).toFixed(1)}% | too-much caught ${(100*o.tp/(o.tp+o.fn)).toFixed(1)}% | n ${n}`;};
console.log('overstock, all        ',S(O));console.log('overstock, clear cases',S(O2));console.log('whole-shop month inside the year-ahead range',(100*bandY[0]/bandY[1]).toFixed(1)+'% of',bandY[1]);
console.log('cash flow adds up to the orders in',flow.join('/'),'shops');console.log('delivery time after 6 orders: off by',(sum(lead.map(l=>l[0]))/lead.length).toFixed(1),'days; the supplier\'s own promise off by',(sum(lead.map(l=>l[1]))/lead.length).toFixed(1),'days');
