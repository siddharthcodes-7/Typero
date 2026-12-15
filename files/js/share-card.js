(() => {
  "use strict";
  const logo=new Image();
  logo.src=document.querySelector("#root")?"/t-logo/glass-128.webp":"./assets/logo/glass-128.webp";
  function makeCard(result) {
    const canvas=document.createElement("canvas");
    canvas.width=1200; canvas.height=630;
    const ctx=canvas.getContext("2d");
    const obsidian=document.documentElement.dataset.theme==="dark";
    const colors=obsidian?getComputedStyle(document.documentElement):null;
    const accent=colors?.getPropertyValue("--accent-bright").trim()??"#ccf500";
    const rim=colors?.getPropertyValue("--accent-border").trim()??"#ccf50066";
    const glaze=ctx.createLinearGradient(0,0,1200,630);
    glaze.addColorStop(0,obsidian?"#2b101b":"#181d0d");glaze.addColorStop(.52,"#08090b");glaze.addColorStop(1,"#131c29");
    ctx.fillStyle=glaze;ctx.fillRect(0,0,1200,630);
    ctx.strokeStyle=rim;ctx.lineWidth=2;ctx.strokeRect(28,28,1144,574);
    if(logo.complete&&logo.naturalWidth)ctx.drawImage(logo,64,63,76,76);
    else {
      ctx.fillStyle=accent;ctx.font="700 34px monospace";ctx.fillText("{T}",70,111);
    }
    ctx.fillStyle="#effdfa";ctx.font="700 38px system-ui";ctx.fillText("typero",158,113);
    let name="driver";
    try {name=(localStorage.getItem("typero.username")||name).slice(0,24);}catch{}
    ctx.textAlign="right";ctx.fillStyle="#a7bdc6";ctx.font="500 25px monospace";ctx.fillText("@"+name,1128,110);
    ctx.textAlign="left";ctx.fillStyle=obsidian?accent:"#dcfff5";ctx.font="800 156px system-ui";ctx.fillText(String(result.wpm||0),65,330);
    const w=ctx.measureText(String(result.wpm||0)).width;
    ctx.font="700 42px monospace";ctx.fillStyle=accent;ctx.fillText("WPM",86+w,330);
    if(result.pb){ctx.fillStyle=obsidian?"#30d158":accent;ctx.font="700 23px monospace";ctx.fillText("PERSONAL BEST",74,386);}
    ctx.strokeStyle=obsidian?rim:"#9ee9e144";ctx.beginPath();ctx.moveTo(66,431);ctx.lineTo(1134,431);ctx.stroke();
    for(const [i,value,label] of [[0,(result.accuracy ?? 100)+"%","Accuracy"],[1,result.consistency==null?"—":result.consistency+"%","Consistency"],[2,(result.streak||0)+"d","Daily streak"]]){
      const x=73+360*i;
      ctx.fillStyle="#d9f5f0";ctx.font="700 40px monospace";ctx.fillText(value,x,507);
      ctx.fillStyle="#a7bdc6";ctx.font="500 22px system-ui";ctx.fillText(label,x,549);
    }
    ctx.fillStyle="#a7bdc6";ctx.font="500 20px monospace";ctx.fillText(String(result.mode||"Typing Test").slice(0,70),74,586);
    return canvas;
  }
  function open(result) {
    const dialog=document.createElement("dialog");
    dialog.className="platform-dialog";dialog.setAttribute("aria-label","Share result card");
    const h=document.createElement("h2");h.textContent="Share result card";
    const canvas=makeCard(result);
    canvas.className="share-preview";canvas.setAttribute("role","img");
    canvas.setAttribute("aria-label",result.wpm+" WPM, "+result.accuracy+"% accuracy");
    const controls=document.createElement("div");controls.className="practice-toolbar";
    const status=document.createElement("p");status.setAttribute("role","status");
    let blob;
    canvas.toBlob(data=>{blob=data;},"image/png");
    function action(label,handler) {
      const b=document.createElement("button");b.className="platform-button";b.type="button";
      b.textContent=label;b.addEventListener("click",handler);controls.append(b);
    }
    action("Copy Image to Clipboard",async()=>{
      try {
        if(!blob)throw new Error("Image is still loading");
        await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
        status.textContent="Image copied.";
      } catch { status.textContent="Clipboard unavailable. Use Download PNG."; }
    });
    action("Download PNG",()=>{
      const a=document.createElement("a");a.download="typero-result.png";a.href=canvas.toDataURL("image/png");a.click();
    });
    action("Close",()=>dialog.close());
    dialog.append(h,canvas,controls,status);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.append(dialog);dialog.showModal();
  }
  window.TyperoShare={makeCard,button(result){
    const b=document.createElement("button");b.type="button";b.className="platform-button";
    b.textContent="Share Result Card";b.addEventListener("click",()=>open(typeof result==="function"?result():result));return b;
  }};
})();
