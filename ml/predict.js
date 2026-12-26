function predict(h){
 const gaps=h.filter(r=>r.gap!=null).map(r=>r.gap)
 const features=[h[2].flow,h.reduce((s,r)=>s+r.flow,0)/3,gaps.length?gaps[0]-gaps.at(-1):0,gaps.length?Math.min(...gaps):50,1-gaps.length/3]
 return trees.reduce((sum,tree)=>{
    let i=0
    while(tree[i].length>1){
       const [k,v,l,r]=tree[i];i=features[k]<=v?l:r
    }
    return sum+tree[i][0]
 },0)/trees.length
}
