export const MOUSE_SENSITIVITY=Object.freeze({min:.2,max:3,step:.05,defaultValue:1});
export function mouseSensitivity(value){
  const number=typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):NaN;
  if(!Number.isFinite(number))return MOUSE_SENSITIVITY.defaultValue;
  return Math.round(Math.max(MOUSE_SENSITIVITY.min,Math.min(MOUSE_SENSITIVITY.max,number))*100)/100;
}
