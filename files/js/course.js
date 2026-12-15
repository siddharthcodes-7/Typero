(() => {
  "use strict";
  const curriculum=window.TyperoCurriculum;
  const store=window.TyperoProgress;
  const engine=window.TyperoHandPractice;
  const key="typero.course.v1";
  const hub=document.getElementById("course-hub");
  const field=document.getElementById("practice-view");
  const heading=document.getElementById("course-task-heading");
  const feedback=document.getElementById("course-feedback");
  const retry=document.getElementById("course-retry");
  const unitIndex=curriculum.flatMap(a=>a.units);
  let tab=0, active, advance;
  const node=(tag,text,cls)=>{const x=document.createElement(tag);if(text)x.textContent=text;if(cls)x.className=cls;return x;};
  function button(text, action) {
    const b=node("button",text,"platform-button");
    b.type="button"; b.addEventListener("click",action); return b;
  }
  const progress=()=>store.read(key,{});
  const count=(p,u)=>Math.min(15,Math.max(0,p[u.id]?.completed||0));
  const openUnit=(p,u)=>{
    const i=unitIndex.indexOf(u);
    return i===0 || count(p,unitIndex[i-1])===15;
  };
  function certificate(achievement) {
    const report=document.createElement("dialog");
    report.className="platform-dialog";
    report.setAttribute("aria-label","Achievement certificate");
    let name="@driver";
    try {name="@"+(localStorage.getItem("typero.username")||"driver");}catch{}
    report.append(node("h2","Typero Achievement Certificate"),node("p",name),
      node("h3",achievement.title),node("p","Completed all units and mastery checkpoints."),
      button("Print or save as PDF",()=>window.print()),button("Close",()=>report.close()));
    report.classList.add("course-certificate");
    report.addEventListener("close",()=>report.remove(),{once:true});
    document.body.append(report);
    report.showModal();
  }
  function showHub() {
    clearTimeout(advance);
    active=null;
    engine.pause();
    field.hidden=true;
    hub.hidden=false;
    render();
  }
  function beginView(context,free) {
    clearTimeout(advance);
    hub.hidden=true;
    field.hidden=false;
    feedback.hidden=retry.hidden=true;
    heading.textContent=context;
    window.scrollTo(0,0);
    engine.free(free);
  }
  function launch(unit, achievement, index) {
    active={unit,achievement,index};
    const task=unit.tasks[index];
    const gate=index===14?92:90;
    beginView("Achievement "+(achievement+1)+" · Unit "+(curriculum[achievement].units.indexOf(unit)+1)+
      " · Task "+(index+1)+" of 15 · "+task.label,false);
    engine.load(task.text,result=>{
      const p=progress();
      const previous=p[unit.id]||{completed:0,attempts:[]};
      const complete=result.accuracy>=gate;
      const record={ id:result.id, wpm:result.wpm, accuracy:result.accuracy, ms:result.ms, time:Date.now(),task:index };
      p[unit.id]={
        completed:complete?Math.max(previous.completed||0,index+1):previous.completed||0,
        best:Math.max(previous.best||0,result.wpm),
        attempts:[record,...(previous.attempts||[])]
      };
      store.write(key,p);
      feedback.hidden=false;
      if(!complete) {
        feedback.textContent=Number(result.accuracy.toFixed(1))+"% accuracy. Aim for at least "+gate+"% to advance.";
        retry.hidden=false;
        retry.focus();
        return;
      }
      store.record(result);
      feedback.textContent=index===14 ? "Unit complete · Mastery checkpoint passed." : "Task complete · Next task is ready.";
      advance=setTimeout(()=>{
        if(index===14)showHub();
        else launch(unit,achievement,index+1);
      },950);
    });
  }
  function render() {
    const p=progress(), selected=curriculum[tab];
    const total=selected.units.length*15;
    const done=selected.units.reduce((sum,unit)=>sum+count(p,unit),0);
    const banner=node("header","","workspace-heading");
    banner.append(node("h1","Hand Gesture Course"),node("p","Build touch-typing habits with real code and live finger guidance."));
    const rail=node("div","","course-rail lens-control"), cards=node("div","","course-units");
    rail.style.setProperty("--lens-count",curriculum.length);
    rail.setAttribute("role","group");
    rail.setAttribute("aria-label","Achievements");
    curriculum.forEach((a,i)=>{
      const control=button(a.title,()=>{tab=i;render();hub.querySelector(".course-rail").children[i]?.focus();});
      control.setAttribute("aria-pressed",String(tab===i));rail.append(control);
    });
    const weak=window.TyperoAnalytics.weak(false).filter(ch=>/^[\x21-\x7e]$/.test(ch)).slice(0,4);
    const next=selected.units.find(unit=>openUnit(p,unit)&&count(p,unit)<15);
    const features=node("div","","course-features");
    const resume=node("section","","course-feature course-feature--resume");
    const meter=node("progress");
    meter.max=total;
    meter.value=done;
    meter.setAttribute("aria-label",selected.title+" completed tasks");
    resume.append(node("p",selected.title,"workspace-label"),
      node("h2",next?.title|| (done===total?"Achievement complete":"Continue the roadmap")),
      node("p",next?"Task "+(count(p,next)+1)+" of 15 · "+done+" of "+total+" in this achievement":
        done===total?"All "+ total +" tasks complete.":"Complete the previous achievement to unlock these units.","platform-muted"),
      meter);
    if(next)resume.append(button(done?"Resume lesson":"Start course",()=>launch(next,tab,count(p,next))));
    if(done===total)resume.append(button("Achievement certificate",()=>certificate(selected)));
    const free=node("section","","course-feature");
    free.append(node("h2","Free Code Practice"),node("p","Choose a language and practice at your own pace.","platform-muted"),
      button("Free Code Practice",()=>{active=null;beginView("Free Code Practice",true);}));
    const weakCard=node("section","","course-feature");
    weakCard.append(node("h2","Your Problem Keys"),
      node("p",weak.length?weak.join("  "):"Finish a typing test to identify keys to practice.",weak.length?"course-problem-keys":"platform-muted"),
      button("Practice problem keys",()=>{
      if(!weak.length){location.href="./index.html?mode=weak-keys";return;}
      active=null;
      beginView("Your Problem Keys · "+weak.join(" "),false);
      engine.load(Array.from({length:12},(_,i)=>weak[i%weak.length].repeat(2)).join(" "), result=>{
        store.record(result);
        feedback.textContent="Complete · "+result.wpm+" WPM · "+Math.round(result.accuracy)+"% accuracy";
        feedback.hidden=false;
      });
    }));
    features.append(resume,free,weakCard);
    const roadmap=node("section","","course-roadmap");
    const roadmapHeading=node("h2","Lesson roadmap");
    roadmap.append(roadmapHeading,rail,cards);
    selected.units.forEach((unit,i)=>{
      const finished=count(p,unit), unlocked=openUnit(p,unit);
      const card=node("section","","course-card");
      card.dataset.locked=String(!unlocked);
      const group=node("div","","course-card-head");
      const control=button(!unlocked?"Locked":finished===15?"Restart":finished?"Resume · "+(finished+1)+"/15":"Start",
        ()=>launch(unit,tab,finished===15?0:finished));
      control.disabled=!unlocked;
      control.setAttribute("aria-label",control.textContent+" unit "+(i+1)+", "+unit.title);
      group.append(node("h3","Unit "+(i+1)+" · "+unit.title),control);
      const segments=node("div","","course-progress");
      segments.setAttribute("role","img");segments.setAttribute("aria-label",finished+" of 15 tasks complete");
      for(let j=0;j<15;j++) segments.append(node("i","",j<finished?"done":""));
      const records=p[unit.id]?.attempts||[];
      const average=field=>records.length?Math.round(records.reduce((sum,x)=>sum+x[field],0)/records.length):"—";
      card.append(group,segments,node("p",records.length ? "Avg "+average("wpm")+" WPM · "+average("accuracy")+"% accuracy · "+
        Math.round(records.reduce((sum,x)=>sum+x.ms,0)/1000)+"s practiced" : finished+" of 15 tasks complete","platform-muted"));
      cards.append(card);
    });
    hub.replaceChildren(banner,features,roadmap);
  }
  document.getElementById("course-back").addEventListener("click", showHub);
  retry.addEventListener("click",()=>{if(active)launch(active.unit,active.achievement,active.index);});
  window.addEventListener("storage",event=>{if(event.key===key&&!hub.hidden)render();});
  window.addEventListener("typero:cloud-synced",()=>{if(!hub.hidden)render();});
  render();
  if(new URLSearchParams(location.search).get("practice")==="free")beginView("Free Code Practice",true);
})();
