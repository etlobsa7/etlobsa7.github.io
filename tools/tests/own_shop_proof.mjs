// "Tested on your own shop": is the score the app shows an owner from their last 6 months a fair guide to the next 6?
import { loadStore, pickProducts, LIMITS, SUPPLIERS } from './sim.mjs'; const { Engine } = await import(process.env.ENGINE);
const [dir,seed='2015']=process.argv.slice(2);const R=[];let ms=0,runs=0;
for(const st of ['CA_1','CA_2','CA_3','CA_4','TX_1','TX_2','TX_3','WI_1','WI_2','WI_3'])for(const y of [2014,2015]){const d=loadStore(dir,st),pk=pickProducts(d,y,40,+seed).picked,m0=(y-2-d.y0)*12;
 const mk=k=>{const ws=Engine.blankWorkspace();Object.assign(ws.settings,{orderCost:20,holdRate:25,lastMonth:(11+k)%12+1});ws.suppliers=SUPPLIERS.map(s=>({...s}));ws.products=pk.map((it,i)=>{const h=it.m.slice(m0+k,m0+24+k);return{id:'p'+i,name:it.id,supplierId:SUPPLIERS[i%3].id,profileId:'flat',sales:h.slice(12),older:h.slice(0,12),cost:1,price:2,onHand:20,onOrder:0,sl:95,altSuppliers:[],fcHist:[]};});return Engine.sanitize(ws,LIMITS).ws;};
 const t=Date.now(),a=Engine.proof(mk(0));ms+=Date.now()-t;runs++;const b=Engine.proof(mk(6));if(a&&b)R.push([a,b]);}
const m=f=>(100*R.reduce((s,x)=>s+f(x),0)/R.length).toFixed(1);
console.log('shops',R.length,'| shown to the owner: shop',m(x=>x[0].shop.app),'avg3',m(x=>x[0].shop.avg),'last year',m(x=>x[0].shop.ly??0),'product',m(x=>x[0].product.app),'avg3',m(x=>x[0].product.avg));
console.log('next 6 months really: shop',m(x=>x[1].shop.app),'product',m(x=>x[1].product.app),'| typical gap shown vs next: shop',m(x=>Math.abs(x[0].shop.app-x[1].shop.app)),'product',m(x=>Math.abs(x[0].product.app-x[1].product.app)),'points |',(ms/runs).toFixed(0)+' ms for 40 products');
