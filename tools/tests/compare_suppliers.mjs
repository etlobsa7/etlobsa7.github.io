// Compare suppliers: does the supplier the app calls cheapest really cost less over the following real year?
// Every product gets a second supplier with a different price, delivery time and minimum; both are played for the whole year.
import { loadStore, pickProducts, replay, SUPPLIERS, LINE, mulberry } from './sim.mjs'; const { Engine } = await import(process.env.ENGINE);
let n=0,ok=0,close=0,saveApp=0,saveBest=0,base=0,priceOnly=0,sp=0;const sum=a=>a.reduce((x,y)=>x+y,0);
for(const st of ['CA_1','CA_2','CA_3','CA_4','TX_1','TX_2','TX_3','WI_1','WI_2','WI_3'])for(const y of [2014,2015]){const d=loadStore(process.argv[2],st),pk=pickProducts(d,y,40,2015),r=mulberry(y*31+st.charCodeAt(3)*7+st.charCodeAt(0));
 const alt=pk.picked.map((_,i)=>({s:SUPPLIERS[(i+1+Math.floor(r()*2))%3].id,f:.90+.2*r()}));const c0=(i,p)=>Math.round(p*55)/100,c1=(i,p)=>Math.round(p*55*alt[i].f)/100;let first=null;
 const run=o=>{const a=[1,2,3].map(k=>replay({...Engine,compute:(w,t)=>{const q=Engine.compute(w,t);first=first||q;return q;}},d,{year:y,run:k,products:pk.picked,...o}));return pk.picked.map((_,i)=>sum(a.map(z=>{const p=z.perProduct[i],perLine=20*(LINE+z.orders/z.lines);return p.served*p.cost+p.lines*perLine+p.stockValue*.25+p.lost*(p.price-p.cost);}))/3);};
 const A=run({altOf:(i,p)=>[{supplierId:alt[i].s,cost:c1(i,p)}]});const rows=first.rows;const B=run({supOf:i=>alt[i].s,costOf:c1});
 A.forEach((a,i)=>{const b=B[i],cmp=rows[i].compare;if(cmp.length<2)return;const pickAlt=!cmp[0].current,best=Math.min(a,b),got=pickAlt?b:a;n++;base+=a;saveApp+=a-got;saveBest+=a-best;const near=Math.abs(a-b)/Math.min(a,b)<.01;if(near)close++;else if(got===best)ok++;const po=alt[i].f<1?b:a;sp+=a-po;if(!near&&po===best)priceOnly++;});}
console.log(JSON.stringify({products:n,tooCloseToCall:close,right:ok,rightShare:+(100*ok/(n-close)).toFixed(1),byPriceAlone:+(100*priceOnly/(n-close)).toFixed(1),savedOfPossible:+(100*saveApp/saveBest).toFixed(1),savedByPriceAlone:+(100*sp/saveBest).toFixed(1)}));
