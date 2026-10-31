// Local date strings are stored as entered; do not shift month via UTC conversion.
export function matchesStartMonth(start:string|undefined|null,month:string){
 if(!month)return true;
 if(month==='undated')return !start;
 return /^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&!!start&&start.slice(0,7)===month;
}
