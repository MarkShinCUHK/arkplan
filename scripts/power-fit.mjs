// Fixed-shape log model, with centered covariates. Coefficients are empirical,
// not a reconstruction of the game's implementation. No per-character adjustment.
export function fit(train,mode) {
  const constrained=["constrained","stats","complete"].includes(mode);
  const names=constrained ? ["amp","skill","rank","ancient"] : ["amp","engraving","gems","gridGem","skill","core","ancient"];
  if (mode==="stats" || mode==="complete") names.push("stats","level","active");
  if (mode==="gear") names.push("boost");
  const base=x=>constrained ? x.item+x.boost+x.gridGem+x.engraving+x.gems : mode==="gear"?x.item:x.base;
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const center=names.map(k=>mean(train.map(r=>r.x[k])));
  const cols=names.map((k,j)=>train.map(r=>r.x[k]-center[j]));
  const y=train.map(r=>Math.log(r.y)-base(r.x));
  const intercept=mean(y);
  const residual=y.map(v=>v-intercept);
  const coef=names.map(()=>0);
  const squares=cols.map(c=>c.reduce((a,b)=>a+b*b,0));
  // Ridge coordinate descent keeps near-constant columns from exploding.
  for(let pass=0;pass<1000;pass++){
    let max=0;
    cols.forEach((col,j)=>{
      const dot=col.reduce((s,v,i)=>s+v*residual[i],0);
      const next=(dot+squares[j]*coef[j])/(squares[j]*1.01+1e-9);
      const change=next-coef[j];
      col.forEach((v,i)=>{residual[i]-=change*v;});
      coef[j]=next;
      max=Math.max(max,Math.abs(change));
    });
    if(max<1e-10)break;
  }
  const bias=intercept-center.reduce((s,v,i)=>s+v*coef[i],0);
  return {
    weights:{bias,...Object.fromEntries(names.map((n,j)=>[n,coef[j]]))},
    predict:x=>Math.round(Math.exp(base(x)+bias+names.reduce((s,k,j)=>s+x[k]*coef[j],0))*100)/100
  };
}

export function report(rows,model){
  if (!rows.length) return {n:0};
  const errors=rows.map(r=>Math.abs(model.predict(r.x)-r.y)/r.y*100).sort((a,b)=>a-b);
  const q=p=>{
    const rank=(errors.length-1)*p,lo=Math.floor(rank);
    return Number((errors[lo]+(errors[Math.ceil(rank)]-errors[lo])*(rank-lo)).toFixed(4));
  };
  return {n:errors.length,exact:errors.filter(v=>v===0).length,medianPct:q(.5),p95Pct:q(.95),maxPct:q(1)};
}

// Allocate whole expeditions using counts only, never their scores.
export function groupedFolds(rows,n=5) {
  const groups=new Map();
  const counts={dealer:0,support:0};
  for(const row of rows) {
    const g=groups.get(row.group)??{dealer:0,support:0,rows:[]};
    g[row.role]++; counts[row.role]++; g.rows.push(row);
    groups.set(row.group,g);
  }
  const folds=Array.from({length:Math.min(groups.size,n)},()=>({dealer:0,support:0,rows:[]}));
  const roles=["dealer","support"];
  const size=g=>roles.reduce((s,k)=>s+(g[k]/(counts[k]||1))**2,0);
  for(const g of Array.from(groups.values()).sort((a,b)=>size(b)-size(a))){
    const penalty=f=>size({dealer:f.dealer+g.dealer,support:f.support+g.support})-size(f);
    const f=folds.reduce((a,b)=>penalty(b)<penalty(a)?b:a);
    f.rows.push(...g.rows);
    for (const role of roles) f[role]+=g[role];
  }
  return folds.map(f=>f.rows);
}

export function validate(folds,role,mode,full){
  const errors=[];
  const coefficients=[];
  for(const test of folds){
    const training=folds.filter(f=>f!==test).flat().filter(r=>r.role===role && (mode!=="complete"||full(r)));
    if(training.length<10)continue;
    const model=fit(training,mode);
    coefficients.push(model.weights);
    for(const r of test) if(r.role===role) errors.push({...r, prediction:model.predict(r.x)});
  }
  const metrics=arr=>report(arr.map(r=>({x:r.prediction,y:r.y})),{predict:x=>x});
  const range=Object.fromEntries(Object.keys(coefficients[0]??{}).map(k=>{
    const values=coefficients.map(w=>w[k]);
    return [k,[Math.min(...values),Math.max(...values)].map(n=>Number(n.toFixed(6)))];
  }));
  return {test:metrics(errors),complete:metrics(errors.filter(full)),partial:metrics(errors.filter(r=>!full(r))),range};
}
