(() => {
  "use strict";
  const key = "typero.telemetry.v1";
  const store = window.TyperoProgress;
  const rows = ["1234567890-=", "qwertyuiop[]\\", "asdfghjkl;'", "zxcvbnm,./"];
  const clamp = (n, min, max) => Math.max(min, Math.min(max,n));
  const number = n => Number.isFinite(n) ? n : 0;

  function session() {
    return { keys: {}, grams: {}, bins: [], previous:0, errors:0 };
  }
  function press(run, target, correct, at, context) {
    const expected = target.toLowerCase();
    const entry = run.keys[expected] ??= { attempts:0, missed:0, latency:0, samples:0 };
    const delta = at - run.previous;
    if (run.previous && delta > 0 && delta < 1500) { entry.latency += delta; entry.samples++; }
    entry.attempts++;
    run.previous = at;
    if (!correct) {
      entry.missed++;
      run.errors++;
      const bin = run.bins[Math.floor(at / 1000)] ??= { net:0, raw:0, errors:0 };
      bin.errors++;
      if (context && context.length > 1 && !context.includes("\n")) {
        const gram = context.toLowerCase();
        run.grams[gram] = (run.grams[gram] || 0) + 1;
      }
    }
  }
  function sample(run, elapsed, net, raw) {
    const bin = run.bins[Math.floor(elapsed)] ??= {errors:0};
    bin.net = net;
    bin.raw = raw;
  }
  function readRuns() {
    const saved = store.read(key, {});
    return Array.isArray(saved.runs) ? saved.runs : [];
  }
  function consistency(series) {
    if (series.length < 2) return 100;
    const mean = series.reduce((sum,b) => sum + number(b.net),0) / series.length;
    if (mean === 0) return 100;
    const deviation = Math.sqrt(series.reduce((sum,b) => sum + (number(b.net)-mean)**2,0)/series.length);
    return Math.round(clamp(100 * (1 - deviation/mean),0,100));
  }
  function finish(run, result) {
    const points = Array.from(run.bins, bin => ({net:number(bin?.net),raw:number(bin?.raw),errors:number(bin?.errors)}));
    const row = { id:result.id, date:Date.now(), keys:run.keys, grams:run.grams, points, ...result, consistency:consistency(points) };
    store.write(key,{runs:[row,...readRuns().filter(run=>run.id!==row.id)].slice(0,60)});
    show(row);
    return row;
  }
  function totals() {
    const keys = Object.create(null), grams = Object.create(null);
    for(const run of readRuns()) {
      for(const [char, entry] of Object.entries(run.keys || {})) {
        const e = keys[char] ??= { attempts:0,missed:0,latency:0,samples:0 };
        for (const field of Object.keys(e)) e[field] += number(entry[field]);
      }
      for(const [gram, n] of Object.entries(run.grams||{})) grams[gram]=(grams[gram]||0)+number(n);
    }
    return {keys,grams};
  }
  function weak(includeBigrams=true) {
    const {keys,grams}=totals();
    const keysRanked=Object.entries(keys).filter(([ch,e])=>/\S/.test(ch)&&(e.missed>0||e.attempts>=2)).map(([ch,e])=>({
      ch, priority: (e.missed/e.attempts)*3+Math.min(1.5,e.latency/Math.max(1,e.samples)/500)
    })).sort((a,b)=>b.priority-a.priority);
    const bigrams=includeBigrams?Object.entries(grams).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]):[];
    return [...new Set([...bigrams,...keysRanked.map(x=>x.ch)])].slice(0,8);
  }
  function practice(items,target=weak(),lines=10) {
    const pool=items.filter(item=>item.trim());
    if (!pool.length) return "";
    const match=pool.filter(item=>target.some(ch=>item.toLowerCase().includes(ch)));
    return Array.from({length:lines},(_,i)=>{
      const source=i%5!==4&&match.length?match:pool;
      return source[Math.floor(Math.random()*source.length)];
    }).join("\n");
  }

  function show(data=readRuns()[0]) {
    const panel=document.getElementById("typero-analytics");
    if(!panel)return;
    panel.replaceChildren();
    const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text||"";return el;};
    const heading=make("h2","Typing analytics");
    panel.append(heading);
    if(!data){panel.append(make("p","Finish a test to see your speed and problem keys."));return;}
    const points=data.points||[];
    panel.append(make("p", data.consistency+"% consistency · Solid line: Net WPM · Dashed line: Raw WPM · × mistakes"));
    if(points.length) {
      const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg"), width=690,height=170;
      function shape(tag,attrs) {
        const child=document.createElementNS(ns,tag);
        for(const [attr,val] of Object.entries(attrs))child.setAttribute(attr,val);
        svg.append(child);
        return child;
      }
      svg.classList.add("analytics-chart");
      svg.setAttribute("viewBox", "0 0 720 200");
      svg.setAttribute("role","img");
      svg.setAttribute("aria-label","Speed and mistakes by second");
      const max=Math.max(20,...points.map(point=>point.raw));
      const x=i=>15+width*i/Math.max(1,points.length-1);
      const y=v=>height+10-height*v/max;
      for(const f of [.25,.5,.75,1])shape("line",{x1:15,x2:705,y1:y(max*f),y2:y(max*f),stroke:"var(--line-strong)"});
      function path(field) {
        return points.map((point,i)=>{
          if(!i)return "M"+x(i)+" "+y(point[field]);
          const mid=(x(i-1)+x(i))/2;
          return "C"+mid+" "+y(points[i-1][field])+" "+mid+" "+y(point[field])+" "+x(i)+" "+y(point[field]);
        }).join(" ");
      }
      const defs=shape("defs",{});
      const gradient=document.createElementNS(ns,"linearGradient");
      gradient.id="analytics-fill";
      gradient.setAttribute("x2","0");gradient.setAttribute("y2","1");
      for(const [offset,opacity] of [[0,.26],[1,0]]) {
        const stop=document.createElementNS(ns,"stop");
        stop.setAttribute("offset",offset);stop.setAttribute("stop-color","var(--accent)");
        stop.setAttribute("stop-opacity",opacity);gradient.append(stop);
      }
      defs.append(gradient);
      shape("path",{d:path("net")+" L"+x(points.length-1)+" 181 L15 181 Z",fill:"url(#analytics-fill)"});
      shape("path",{d:path("raw"),fill:"none",stroke:"var(--ink-2)","stroke-dasharray":"5 4"});
      shape("path",{d:path("net"),fill:"none",stroke:"var(--accent)","stroke-width":2,"stroke-linejoin":"round"});
      points.forEach((point,i)=>{
        if(!point.errors)return;
        const mark=shape("text",{x:x(i),y:Math.min(190,y(point.net)+15),"text-anchor":"middle"});
        mark.style.fill="var(--danger)";mark.textContent="×";
      });
      const cursor=shape("line",{x1:15,x2:15,y1:10,y2:182,stroke:"var(--ink-2)"});
      const control=make("input");
      control.type="range";control.min="0";control.max=points.length-1;
      control.value=points.length-1;control.setAttribute("aria-label","Inspect typing second");
      const details=make("output");
      function inspect(i) {
        const point=points[i];
        control.value=i;
        cursor.setAttribute("x1",x(i));cursor.setAttribute("x2",x(i));
        details.textContent=i+"s · "+point.net+" net WPM · "+point.raw+" raw WPM · "+point.errors+" errors";
      }
      control.addEventListener("input",()=>inspect(Number(control.value)));
      svg.addEventListener("pointermove",e=>{
        const matrix=svg.getScreenCTM();
        if(!matrix)return;
        const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        inspect(clamp(Math.round((point.x-15)/width*(points.length-1)),0,points.length-1));
      });
      panel.append(svg,control,details);
      inspect(points.length-1);
    }
    const {keys,grams}=totals();
    panel.append(make("h3","QWERTY heatmap"),make("p","Green · Fast and accurate   Amber · Slow   Red · Frequently missed"));
    const heat=make("div");heat.className="analytics-keys";
    for(const row of rows) {
      const cells=make("div");cells.className="analytics-key-row";
      for(const ch of row) {
        const e=keys[ch];
        const cell=make("span",ch.toUpperCase());
        if(e?.attempts){
          const latency=Math.round(e.latency/Math.max(1,e.samples));
          cell.className=e.missed/e.attempts>=.12?"miss":latency>320?"slow":"fast";
          cell.title=ch+": "+latency+" ms · "+e.missed+" / "+e.attempts+" missed";
          cell.setAttribute("aria-label",cell.title);
        }
        cells.append(cell);
      }
      heat.append(cells);
    }
    const misses=Object.entries(grams).sort((a,b)=>b[1]-a[1]).slice(0,5);
    const pills=make("ul");pills.className="analytics-grams";
    for(const [gram,n] of misses)pills.append(make("li",gram+" ×"+n));
    panel.append(heat,make("h3","Top 5 missed bigrams"),misses.length?pills:make("p","No missed bigrams yet."));
  }

  window.TyperoAnalytics={session,press,sample,finish,weak,practice,consistency,show};
  window.addEventListener("typero:cloud-synced",()=>show());
  window.addEventListener("storage",event=>{if(event.key===key)show();});
  document.addEventListener("DOMContentLoaded",()=>show());
})();
