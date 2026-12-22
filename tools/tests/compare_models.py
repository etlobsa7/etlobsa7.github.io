"""The app's month-ahead forecast against standard models (Nixtla statsforecast) on the same products and months.
Usage: compare_models.py <export.json> <out.json> [part 0-3]"""
import json,sys,time,warnings; warnings.filterwarnings('ignore')
import numpy as np,pandas as pd
from statsforecast import StatsForecast
from statsforecast.models import *
D=json.load(open(sys.argv[1])); part=sys.argv[3] if len(sys.argv)>3 else None
fast=[Naive(),SeasonalNaive(12),HistoricAverage(),WindowAverage(3,alias='Average of 3 months'),WindowAverage(12,alias='Average of 12 months'),SimpleExponentialSmoothingOptimized(),Holt(),HoltWinters(12),CrostonOptimized(),ADIDA(),IMAPA(),TSB(.2,.2),Theta(12),OptimizedTheta(12)]
slow={'a':[AutoETS(12)],'b':[AutoTheta(12)],'c':[AutoCES(12)],'d':[AutoARIMA(season_length=12)]}
models=fast if part=='fast' else slow[part]
df=pd.concat([pd.DataFrame({'unique_id':x['id'],'ds':pd.date_range('2012-01-01',periods=36,freq='MS'),'y':np.array(x['m'],float)}) for x in D])
t=time.time(); cv=StatsForecast(models=models,freq='MS',n_jobs=1,fallback_model=Naive()).cross_validation(df=df,h=1,step_size=1,n_windows=12)
cols=[c for c in cv.columns if c not in('unique_id','ds','cutoff','y')]; R={}
app=pd.DataFrame([(x['id'],d,a) for x in D for d,a in zip(pd.date_range('2014-01-01',periods=12,freq='MS'),x['app'])],columns=['unique_id','ds','app']); cv=cv.merge(app,on=['unique_id','ds'])
cv['shop']=cv.unique_id.str[:8]
for c in cols+['app']:
    f=cv[c].clip(lower=0); tot=cv.assign(f=f).groupby(['shop','ds'])[['f','y']].sum()
    R[c]={'product':round(100*(1-(f-cv.y).abs().sum()/cv.y.sum()),1),'shop':round(100*(1-(tot.f-tot.y).abs().sum()/tot.y.sum()),1),'shops_app_wins':int(sum(((g['app']-g.y).abs().sum()<(g[c].clip(lower=0)-g.y).abs().sum()) for _,g in cv.groupby('shop')))}
json.dump(R,open(sys.argv[2],'w')); print(part,round(time.time()-t),'s'); [print(f'{k:28s}',v) for k,v in sorted(R.items(),key=lambda q:-q[1]['product'])]
