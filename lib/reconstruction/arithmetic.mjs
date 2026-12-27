// Controlled, bounded basic arithmetic. No evaluation of JavaScript,
// identifiers, functions, source expressions, or network-backed calculations.
export function calculateArithmetic(input){
  if(typeof input!=="string"||input.length>100)return {ok:false,error:"Expression too long"};
  const text=input.replace(/\s+/g,"").replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-");
  let pos=0;
  const fail=message=>{throw Error(message);};
  function factor(){
    let sign=1;
    if(text[pos]==="+"||text[pos]==="-"){if(text[pos++]==="-")sign=-1;}
    const match=text.slice(pos).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i);
    if(!match)fail("Enter a valid expression");
    pos+=match[0].length;
    const number=sign*Number(match[0]);if(!Number.isFinite(number))fail("Value out of range");
    return number;
  }
  function term(){
    let result=factor();
    while(text[pos]==="*"||text[pos]==="/"){
      const op=text[pos++],right=factor();
      if(op==="/"&&right===0)fail("Cannot divide by zero");
      result=op==="*"?result*right:result/right;
      if(!Number.isFinite(result))fail("Value out of range");
    }return result;
  }
  try{
    let result=term();
    while(text[pos]==="+"||text[pos]==="-"){const op=text[pos++],right=term();result=op==="+"?result+right:result-right;if(!Number.isFinite(result))fail("Value out of range");}
    if(pos!==text.length)fail("Enter a valid expression");
    return {ok:true,value:String(Number(result.toPrecision(12)))};
  }catch(error){return {ok:false,error:error.message};}
}
