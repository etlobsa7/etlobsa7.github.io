import { loadStore } from './sim.mjs'; const [dir]=process.argv.slice(2);const h=s=>{let x=7;for(const c of s)x=(x*31+c.charCodeAt(0))>>>0;return x;},sum=a=>a.reduce((x,y)=>x+y,0),mean=a=>sum(a)/a.length;const med=a=>{const b=a.slice().sort((x,y)=>x-y);return b[b.length>>1];};
const ST=dir.includes('uk')?['UK']:['CA_1','CA_2','CA_3','CA_4','TX_1','TX_2','TX_3','WI_1','WI_2','WI_3'];
// maxgap: longest run of zero-sales days, and how sudden the stop was
const R={};const rule={live:(m,A)=>m.slice(-5).every(v=>v<=.2*A)};
const cand={
 live:x=>x.l5.every(v=>v<=.2*x.A),
 l5yr:x=>x.l5.every(v=>v<=.2*x.B),
 trickle:x=>x.l5.every(v=>v<=.2*x.A)&&sum(x.l5)>0,
 faded:x=>x.l5.every(v=>v<=.2*x.A)&&x.prev3<=.7*x.B3,
 zero:x=>x.l5.every(v=>v===0),
 l6:x=>x.l6.every(v=>v<=.2*x.A), l5_15:x=>x.l5.every(v=>v<=.15*x.A), l5_10:x=>x.l5.every(v=>v<=.1*x.A), l4:x=>x.l5.slice(1).every(v=>v<=.2*x.A),
 yrfad:x=>x.l5.every(v=>v<=.2*x.B)&&x.prev3<=.85*x.B3, yr25:x=>x.l5.every(v=>v<=.25*x.B), yr15:x=>x.l5.every(v=>v<=.15*x.B), yr4:x=>x.l5.slice(1).every(v=>v<=.15*x.B)&&sum(x.l5.slice(3))<=.1*x.B, yrB5:x=>x.l5.every(v=>v<=.2*x.B)&&x.B>=4, both:x=>x.l5.every(v=>v<=.2*x.B&&v<=.2*Math.max(x.A,.6*x.B)),
 l5vol:x=>x.l5.every(v=>v<=.2*x.A)&&x.B>=5,
};
const T={};for(const c in cand)T[c]=[0,0,0,0];let gapType=[0,0],trickType=[0,0];let base=0;
for(const st of ST){const d=loadStore(dir,st);const nm=d.items[0].m.length;for(const it of d.items){const seen={};for(let t=18;t+3<=nm-1;t++){const H=it.m.slice(Math.max(0,t-24),t);if(sum(H.slice(0,-5))===0)continue;const A=mean(H.slice(-12)),l5=H.slice(-5),B=med(H.slice(0,-5));if(!(A>0)||B<2)continue;const x={A,B,l5,l6:H.slice(-6),prev3:mean(H.slice(-8,-5)),B3:mean(H.slice(-14,-8))};const nx=it.m.slice(t,t+3);const right=nx.every(v=>v<=.2*A),half=mean(nx)<=.5*B;
 for(const c in cand)if(!seen[c]&&cand[c](x)){seen[c]=1;T[c][0]++;if(right)T[c][1]++;if(half)T[c][2]++;if(sum(nx)===0)T[c][3]++;if(c==='live'){const k=sum(l5)===0?0:1;(k?trickType:gapType)[0]++;if(right)(k?trickType:gapType)[1]++;}}}}}
console.log(dir);for(const c in T)console.log(c.padEnd(8),'flags',String(T[c][0]).padStart(5),'stayed under a fifth',(100*T[c][1]/T[c][0]).toFixed(0)+'%','under half its old pace',(100*T[c][2]/T[c][0]).toFixed(0)+'%','sold nothing',(100*T[c][3]/T[c][0]).toFixed(0)+'%');
console.log('live split: total silence',gapType,'trickle',trickType);
