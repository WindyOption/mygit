export function matchesReviewWindow(value:string,window:string,today:string){
 const day=(value||'').slice(0,10);
 if(window==='all')return true;
 if(window==='undated')return !day;
 if(!day)return false;
 return window==='today'?day<=today:day>today;
}
