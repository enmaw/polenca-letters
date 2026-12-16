// esconde o editor antes da primeira pintura, pra não dar spoiler
(function () {
  var h = location.hash || "";
  var received = h.indexOf("#c=") === 0 || h.indexOf("#s=") === 0 ||
    /^\/carta\/[A-Za-z0-9_-]+\/?$/.test(location.pathname || "");
  if (received) {
    document.documentElement.classList.add("recipient-mode");
    document.title = "Você recebeu uma cartinha";
  }
})();

// tamanho da letra que cabe na folha
(function(){
var fitCtx=null;
function wrapLines(text,ctx,maxW){
var lines=0;
String(text||"").split("\n").forEach(function(par){
if(!par){lines++;return}
var words=par.split(/\s+/),cur="";
words.forEach(function(w){
var cand=cur?cur+" "+w:w;
if(ctx.measureText(cand).width<=maxW||!cur){
cur=cand;
while(ctx.measureText(cur).width>maxW&&cur.length>1){
var d=cur.length-1;
while(d>1&&ctx.measureText(cur.slice(0,d)).width>maxW)d--;
lines++;cur=cur.slice(d);
}
}else{lines++;cur=w}
});
lines++;
});
return Math.max(1,lines);
}
window.PolencaFit=function(s,fam){
var cap=Math.min(38,Math.max(18,+s.size||26));
try{
if(!fitCtx)fitCtx=document.createElement("canvas").getContext("2d");
for(var fs=cap;fs>=9;fs-=0.5){
fitCtx.font="700 "+(fs*0.95)+"px '"+fam+"', cursive";
var toL=wrapLines((s.to||"").trim()||"Para você",fitCtx,386);
var fromL=wrapLines((s.from||"").trim()||"Com carinho",fitCtx,386);
fitCtx.font="400 "+fs+"px '"+fam+"', cursive";
var msgL=wrapLines(s.msg||"Sua mensagem…",fitCtx,386);
var used=toL*fs*0.95*1.2+10+msgL*fs*(s.lineSpacing==="apertado"?1.15:s.lineSpacing==="solto"?1.6:1.35)+12+fromL*fs*0.95*1.2;
if(used<=462)return fs;
}
return 9;
}catch(e){return cap}
}
})();
