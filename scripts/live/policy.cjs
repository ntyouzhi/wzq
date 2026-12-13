function exclusion(rule,result,length){
  if(/swap[\s_-]*2|两次交换|二次交换/i.test(rule.normalize('NFKC')))return '不收录 Swap2 对局';
  if(result==='1/2-1/2'&&length<=20)return '和棋须超过 20 手';
  if((result==='1-0'||result==='0-1')&&length<=15)return '胜负局须超过 15 手';
  return '';
}
module.exports=exclusion;
