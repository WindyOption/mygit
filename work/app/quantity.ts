/** Image counts are whole items. Never round a historical fractional count silently. */
export function wholeQuantity(value:unknown):string|null {
 const text=String(value??'').trim().replace(/[张套]$/,'');
 if(!/^\d+(?:\.0{1,2})?$/.test(text))return null;
 return BigInt(text.split('.')[0]).toString();
}
export function quantityDisplay(value:unknown,empty='待填写'){
 const text=String(value??'').trim();
 if(!text)return empty;
 const whole=wholeQuantity(text);
 if(whole===null)return '待核对';
 return whole+(/[张套]$/.test(text)?text.slice(-1):'');
}
