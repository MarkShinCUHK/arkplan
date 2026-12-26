// 10 items per craft; 2026-12-24 fusion recipe. Prices are per unit.
export const recipes = [
  {name:"루멘테르 융화 재료", crystals:120, fee:520, ref:772},
  {name:"장신구 마력핵", crystals:300, fee:600, ref:773},
  {name:"보구 마력핵", crystals:900, fee:1800, ref:774}
] as const;

type Order = {
  item: typeof recipes[number]; wanted: number; stock: number; bundle: number;
  price: number; fee: number; maxRuns?: number;
};

export function craftOptions({item,wanted,stock,bundle,price,fee,maxRuns}: Order) {
  const full=Math.ceil(wanted/10);
  const cap=Math.min(full,maxRuns??full);
  function order(runs:number) {
    const remaining=Math.max(0,wanted-10*runs);
    const amount=runs*item.crystals;
    const bundles=Math.ceil(Math.max(0,amount-stock)/100);
    const fees=runs*fee;
    const products=remaining===0 ? 0 : price>0 ? price*remaining : Infinity;
    const cash=fees+products+(bundles===0?0:bundle>0 ? bundles*bundle : Infinity);
    const value=fees+products+(amount===0?0:bundle>0 ? amount*bundle/100 : Infinity);
    return {runs,remaining,amount,bundles,cash,value,fees,activity:runs*360,
      leftover:Math.max(0,10*runs-wanted),unused:Math.max(0,stock+bundles*100-amount)};
  }
  const purchase=order(0), craft=order(cap);
  const partial=order(Math.min(cap,Math.floor(wanted/10)));
  // All complete ten-packs have identical marginal cost. Only the last
  // partial pack can change which strategy wins. Ties preserve resources.
  const best=price>0 && bundle>0 ? [purchase,partial,craft].reduce((a,b)=>b.value+1e-7<a.value?b:a) : null;
  return {purchase,craft,partial,best};
}
