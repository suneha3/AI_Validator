import { useState, useRef, useCallback, useEffect } from "react";

/* ── Particle canvas ─────────────────────────────────────────────────────── */
function ParticleCanvas() {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current, ctx = c.getContext("2d");
    let W, H, pts, raf;
    const init = () => {
      W = c.width = window.innerWidth; H = c.height = window.innerHeight;
      pts = Array.from({ length: 55 }, () => ({
        x: Math.random()*W, y: Math.random()*H,
        vx:(Math.random()-.5)*.25, vy:(Math.random()-.5)*.25,
        r:Math.random()*1.4+.4, o:Math.random()*.3+.07,
      }));
    };
    const tick = () => {
      ctx.clearRect(0,0,W,H);
      for (const p of pts) {
        p.x+=p.vx; p.y+=p.vy;
        if(p.x<0||p.x>W)p.vx*=-1; if(p.y<0||p.y>H)p.vy*=-1;
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=`rgba(0,210,255,${p.o})`; ctx.fill();
      }
      for(let i=0;i<pts.length;i++) for(let j=i+1;j<pts.length;j++){
        const d=Math.hypot(pts[i].x-pts[j].x,pts[i].y-pts[j].y);
        if(d<110){ctx.beginPath();ctx.moveTo(pts[i].x,pts[i].y);ctx.lineTo(pts[j].x,pts[j].y);
          ctx.strokeStyle=`rgba(0,180,255,${.06*(1-d/110)})`;ctx.stroke();}
      }
      raf=requestAnimationFrame(tick);
    };
    init(); tick();
    window.addEventListener("resize",init);
    return()=>{cancelAnimationFrame(raf);window.removeEventListener("resize",init);};
  },[]);
  return <canvas ref={ref} style={{position:"fixed",inset:0,zIndex:0,pointerEvents:"none"}}/>;
}

/* ── Animated counter ────────────────────────────────────────────────────── */
function Odometer({target}){
  const [v,setV]=useState(0);
  useEffect(()=>{
    let s; const dur=1400;
    const step=ts=>{if(!s)s=ts; const p=Math.min((ts-s)/dur,1); setV(target*(1-Math.pow(1-p,4))); if(p<1)requestAnimationFrame(step);};
    requestAnimationFrame(step);
  },[target]);
  return <>{v.toFixed(1)}<span style={{fontSize:"0.45em",marginLeft:2}}>%</span></>;
}

/* ── Severity ────────────────────────────────────────────────────────────── */
const SEV={
  high:  {c:"#ff3b3b",b:"rgba(255,59,59,.09)", g:"rgba(255,59,59,.35)"},
  medium:{c:"#ff9f0a",b:"rgba(255,159,10,.09)",g:"rgba(255,159,10,.35)"},
  low:   {c:"#5ac8fa",b:"rgba(90,200,250,.09)",g:"rgba(90,200,250,.35)"},
  safe:  {c:"#30d158",b:"rgba(48,209,88,.09)", g:"rgba(48,209,88,.35)"},
};

/* ── History Card ────────────────────────────────────────────────────────── */
function HistoryCard({scan, onDelete}){
  const isAI = scan.verdict==="AI_GENERATED";
  const vc   = isAI?"#ff3b3b":"#30d158";
  return(
    <div style={{...css.hCard, borderColor:vc}}>
      <div style={css.hTop}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:8,height:8,borderRadius:"50%",background:vc,boxShadow:`0 0 6px ${vc}`}}/>
          <span style={{fontSize:11,fontWeight:700,color:vc,fontFamily:"'Space Mono',monospace",letterSpacing:1}}>
            {isAI?"⚠  AI GENERATED":"✓  AUTHENTIC"}
          </span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <span style={{fontSize:18,fontWeight:800,color:vc}}>{(scan.confidence*100).toFixed(1)}%</span>
          <button style={css.hDel} onClick={()=>onDelete(scan._id)}>✕</button>
        </div>
      </div>
      <div style={css.hMeta}>
        <span style={css.hMetaItem}>📄 {scan.fileName}</span>
        <span style={css.hMetaItem}>⏱ {scan.scanTime}s</span>
        <span style={css.hMetaItem}>🗓 {new Date(scan.createdAt).toLocaleString()}</span>
      </div>
      <div style={css.hBar}>
        <div style={{height:"100%",borderRadius:2,width:`${scan.confidence*100}%`,
          background:isAI?"linear-gradient(90deg,#ff3b3b,#ff9f0a)":"linear-gradient(90deg,#30d158,#00d2ff)",
          transition:"width 1s ease"}}/>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════════
   MAIN COMPONENT
═════════════════════════════════════════════════════════════════════════════*/
export default function DeepfakeValidator(){
  const [tab,     setTab]     = useState("analyze"); // analyze | history
  const [drag,    setDrag]    = useState(false);
  const [image,   setImage]   = useState(null);
  const [preview, setPreview] = useState(null);
  const [status,  setStatus]  = useState("idle");
  const [result,  setResult]  = useState(null);
  const [progress,setProgress]= useState(0);
  const [phase,   setPhase]   = useState("");
  const [errMsg,  setErrMsg]  = useState("");
  const [history, setHistory] = useState([]);
  const [hLoad,   setHLoad]   = useState(false);
  const fileRef = useRef();

  const PHASES=["Decoding image…","Running AI classifier…","Checking GAN fingerprints…","Analyzing pixel entropy…","Compiling report…"];

  /* ── fetch history ── */
  const fetchHistory = async()=>{
    setHLoad(true);
    try{
      const r = await fetch("http://localhost:5000/api/history");
      const j = await r.json();
      if(j.success) setHistory(j.scans);
    } catch(e){ console.error("History fetch failed",e); }
    setHLoad(false);
  };

  useEffect(()=>{ if(tab==="history") fetchHistory(); },[tab]);

  /* ── delete scan ── */
  const deleteScan = async(id)=>{
    await fetch(`http://localhost:5000/api/history/${id}`,{method:"DELETE"});
    setHistory(h=>h.filter(s=>s._id!==id));
  };

  /* ── file load ── */
  const loadFile = useCallback((file)=>{
    if(!file||!file.type.startsWith("image/"))return;
    setImage(file); setPreview(URL.createObjectURL(file));
    setResult(null); setErrMsg(""); setStatus("idle");
  },[]);

  const onDrop=e=>{e.preventDefault();setDrag(false);loadFile(e.dataTransfer.files[0]);};

  /* ── analyze ── */
  const analyze = async()=>{
    if(!image)return;
    setStatus("scanning"); setProgress(0); setErrMsg(""); setResult(null);
    let pi=0; setPhase(PHASES[0]);
    const iv=setInterval(()=>{
      setProgress(p=>{
        const n=Math.min(p+Math.random()*7+2,90);
        const ni=Math.min(Math.floor((n/90)*(PHASES.length-1)),PHASES.length-1);
        if(ni!==pi){pi=ni;setPhase(PHASES[ni]);}
        return n;
      });
    },200);
    try{
      const fd=new FormData(); fd.append("image",image);
      const resp=await fetch("http://localhost:5000/api/analyze",{method:"POST",body:fd});
      clearInterval(iv);
      if(!resp.ok){const e=await resp.json();throw new Error(e.error||`HTTP ${resp.status}`);}
      const json=await resp.json();
      setPhase("Analysis complete ✓"); setProgress(100);
      await new Promise(r=>setTimeout(r,350));
      setResult(json.result); setStatus("done");
    } catch(e){ clearInterval(iv); setErrMsg(e.message); setStatus("error"); }
  };

  const reset=()=>{setImage(null);setPreview(null);setResult(null);setErrMsg("");setStatus("idle");setProgress(0);};

  const isAI  = result?.verdict==="AI_GENERATED";
  const vColor= isAI?"#ff3b3b":"#30d158";

  return(
    <div style={css.root}>
      <ParticleCanvas/>
      <div style={css.grid}/>
      <div style={css.app}>

        {/* ══ HEADER ══ */}
        <header style={css.header}>
          <div style={css.logoRow}>
            <div style={css.logoBox}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                  stroke="#00d2ff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <span style={css.logoText}>Deep<span style={{color:"#00d2ff"}}>Shield</span></span>
            <span style={css.badge}>BETA</span>
          </div>
          <p style={css.tagline}>AI · DEEPFAKE · SYNTHETIC CONTENT DETECTION</p>

          {/* ── Tab switcher ── */}
          <div style={css.tabs}>
            <button style={{...css.tab,...(tab==="analyze"?css.tabActive:{})}} onClick={()=>setTab("analyze")}>
              🔍 Analyze
            </button>
            <button style={{...css.tab,...(tab==="history"?css.tabActive:{})}} onClick={()=>setTab("history")}>
              🕑 Scan History {history.length>0&&<span style={css.tabBadge}>{history.length}</span>}
            </button>
          </div>
        </header>

        {/* ══ ANALYZE TAB ══ */}
        {tab==="analyze" && (
          <div style={css.workspace}>

            {/* ── LEFT ── */}
            <div style={css.panel}>
              <div style={css.panelHead}>
                <span style={css.panelLabel}>INPUT IMAGE</span>
                {image&&<span style={css.chip}>{(image.size/1024).toFixed(0)} KB</span>}
              </div>

              {!preview?(
                <div style={{...css.drop,...(drag?css.dropHover:{})}}
                  onDragOver={e=>{e.preventDefault();setDrag(true);}}
                  onDragLeave={()=>setDrag(false)} onDrop={onDrop}
                  onClick={()=>fileRef.current.click()}>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={e=>loadFile(e.target.files[0])}/>
                  <div style={{...css.dropIcon,...(drag?{borderColor:"#00d2ff",background:"rgba(0,210,255,.06)"}:{})}}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                      <rect x="3" y="3" width="18" height="18" rx="3" stroke="rgba(0,210,255,.5)" strokeWidth="1.4"/>
                      <circle cx="8.5" cy="8.5" r="1.5" stroke="rgba(0,210,255,.5)" strokeWidth="1.4"/>
                      <path d="M21 15l-5-5L5 21" stroke="rgba(0,210,255,.5)" strokeWidth="1.4" strokeLinecap="round"/>
                    </svg>
                  </div>
                  <p style={css.dropTitle}>{drag?"Release to upload":"Drop image here"}</p>
                  <p style={css.dropSub}>PNG · JPG · WEBP · max 10 MB</p>
                </div>
              ):(
                <div style={css.imgBox}>
                  <img src={preview} alt="preview" style={css.img}/>
                  {status==="scanning"&&<>
                    <div style={css.scanBeam}/>
                    <div style={css.scanGrid}/>
                    <div style={{...css.corner,top:8,left:8,borderRight:"none",borderBottom:"none"}}/>
                    <div style={{...css.corner,top:8,right:8,borderLeft:"none",borderBottom:"none"}}/>
                    <div style={{...css.corner,bottom:8,left:8,borderRight:"none",borderTop:"none"}}/>
                    <div style={{...css.corner,bottom:8,right:8,borderLeft:"none",borderTop:"none"}}/>
                  </>}
                  {status==="done"&&result&&(
                    <div style={{...css.verdictBadge,background:isAI?"rgba(255,59,59,.92)":"rgba(48,209,88,.92)"}}>
                      {isAI?"⚠  AI GENERATED":"✓  AUTHENTIC"}
                    </div>
                  )}
                  <div style={css.imgFoot}>
                    <span style={css.imgName}>{image?.name}</span>
                    <span style={{...css.imgName,color:"rgba(0,210,255,.7)"}}>{(image?.size/1024).toFixed(0)} KB</span>
                  </div>
                </div>
              )}

              {status==="scanning"&&(
                <div style={css.prog}>
                  <div style={css.progRow}>
                    <span style={css.progPhase}>{phase}</span>
                    <span style={css.progPct}>{Math.round(progress)}%</span>
                  </div>
                  <div style={css.progTrack}>
                    <div style={{...css.progBar,width:`${progress}%`}}/>
                    <div style={{...css.progDot,left:`${progress}%`}}/>
                  </div>
                </div>
              )}

              {status==="error"&&errMsg&&<div style={css.errBox}>⚠  {errMsg}</div>}

              <div style={css.btnRow}>
                {preview&&status!=="scanning"&&<button style={css.btnClear} onClick={reset}>Clear</button>}
                <button style={{...css.btnRun,...(!image||status==="scanning"?css.btnOff:{})}}
                  onClick={analyze} disabled={!image||status==="scanning"}>
                  {status==="scanning"
                    ?<span style={css.btnSpinRow}><span style={css.spin}/> Scanning…</span>
                    :"Run Analysis"}
                </button>
              </div>
            </div>

            {/* ── RIGHT ── */}
            <div style={css.panel}>
              <div style={css.panelHead}>
                <span style={css.panelLabel}>ANALYSIS REPORT</span>
                {result&&<span style={{...css.chip,color:vColor,borderColor:vColor}}>{result.model}</span>}
              </div>

              {status==="idle"&&!result&&(
                <div style={css.empty}>
                  <div style={{opacity:.4}}>
                    <svg width="44" height="44" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="9" stroke="rgba(0,210,255,.15)" strokeWidth="1.5"/>
                      <path d="M12 8v4M12 16h.01" stroke="rgba(0,210,255,.3)" strokeWidth="1.8" strokeLinecap="round"/>
                    </svg>
                  </div>
                  <p style={css.emptyTitle}>Awaiting Input</p>
                  <p style={css.emptySub}>Upload an image and click Run Analysis<br/>to begin AI detection</p>
                </div>
              )}

              {status==="scanning"&&(
                <div style={css.empty}>
                  <div style={css.pulseWrap}>
                    <div style={css.pr1}/><div style={css.pr2}/><div style={css.pcore}/>
                  </div>
                  <p style={css.emptyTitle}>Neural Analysis Running</p>
                  <p style={css.emptySub}>{phase}</p>
                </div>
              )}

              {status==="error"&&(
                <div style={css.empty}>
                  <p style={{fontSize:34}}>⚠️</p>
                  <p style={{...css.emptyTitle,color:"#ff3b3b"}}>Analysis Failed</p>
                  <p style={css.emptySub}>{errMsg}</p>
                </div>
              )}

              {status==="done"&&result&&(
                <div style={css.results}>
                  {/* Verdict card */}
                  <div style={{...css.vCard,borderColor:vColor,boxShadow:`0 0 28px ${isAI?"rgba(255,59,59,.1)":"rgba(48,209,88,.1)"}`}}>
                    <div style={css.vTop}>
                      <div style={{...css.vDot,background:vColor,boxShadow:`0 0 8px ${vColor}`}}/>
                      <span style={{...css.vLabel,color:vColor}}>{isAI?"⚠  AI GENERATED IMAGE":"✓  AUTHENTIC IMAGE"}</span>
                    </div>
                    <div style={css.vMiddle}>
                      <span style={{...css.vNum,color:vColor}}><Odometer target={result.confidence*100}/></span>
                      <div style={css.vMeta}>
                        <span style={css.vMetaLabel}>confidence score</span>
                        <span style={css.vMetaSub}>{isAI?"AI probability":"Authenticity index"}</span>
                      </div>
                    </div>
                    <div style={css.confTrack}>
                      <div style={{...css.confBar,width:`${result.confidence*100}%`,
                        background:isAI?"linear-gradient(90deg,#ff3b3b,#ff9f0a)":"linear-gradient(90deg,#30d158,#00d2ff)"}}/>
                    </div>
                    <div style={css.riskRow}>
                      {["LOW","MED","HIGH","CRIT"].map((lbl,i)=>(
                        <div key={lbl} style={{...css.riskSeg,
                          opacity:result.confidence>=(i*0.25)?1:.18,
                          background:isAI?`rgba(255,${Math.round(59+(3-i)*32)},59,.7)`:"rgba(48,209,88,.6)"}}>
                          {lbl}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Signals */}
                  <div style={css.sigWrap}>
                    <p style={css.sigHead}>DETECTION SIGNALS</p>
                    {result.signals.map((s,i)=>(
                      <div key={i} style={{...css.sigRow,background:SEV[s.severity].b,animationDelay:`${i*70}ms`}}>
                        <div style={{...css.sigDot,background:SEV[s.severity].c,boxShadow:`0 0 6px ${SEV[s.severity].g}`}}/>
                        <span style={css.sigText}>{s.label}</span>
                        <span style={{...css.sevBadge,color:SEV[s.severity].c,borderColor:SEV[s.severity].c}}>
                          {s.severity.toUpperCase()}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Meta + Save indicator */}
                  <div style={css.metaGrid}>
                    {[["ENGINE",result.model],["SCAN TIME",`${result.scanTime}s`],["RAW SCORE",result.score.toFixed(4)],["FILE SIZE",`${(result.fileSize/1024).toFixed(0)} KB`]].map(([k,v])=>(
                      <div key={k} style={css.metaCell}>
                        <span style={css.metaK}>{k}</span>
                        <span style={css.metaV}>{v}</span>
                      </div>
                    ))}
                  </div>
                  <div style={css.savedBadge}>💾 Saved to scan history</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══ HISTORY TAB ══ */}
        {tab==="history"&&(
          <div style={css.historyWrap}>
            <div style={css.historyHead}>
              <span style={css.panelLabel}>SCAN HISTORY — {history.length} records</span>
              <button style={css.refreshBtn} onClick={fetchHistory}>↻ Refresh</button>
            </div>

            {hLoad&&(
              <div style={css.empty}>
                <div style={css.pulseWrap}><div style={css.pr1}/><div style={css.pr2}/><div style={css.pcore}/></div>
                <p style={css.emptySub}>Loading history…</p>
              </div>
            )}

            {!hLoad&&history.length===0&&(
              <div style={css.empty}>
                <p style={{fontSize:32}}>🗂️</p>
                <p style={css.emptyTitle}>No scans yet</p>
                <p style={css.emptySub}>Run your first analysis to see history here</p>
              </div>
            )}

            {!hLoad&&history.length>0&&(
              <div style={css.historyGrid}>
                {history.map(s=><HistoryCard key={s._id} scan={s} onDelete={deleteScan}/>)}
              </div>
            )}
          </div>
        )}

        <footer style={css.footer}>
          DeepShield · MERN Stack + Sightengine AI · MongoDB Atlas · Resume Project — Suneha Passi
        </footer>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Outfit:wght@300;400;500;600;700;800&display=swap');
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
        html,body,#root{height:100%;width:100%;overflow:hidden;background:#05080f;}
        @keyframes beam  {0%{top:-4px}100%{top:100%}}
        @keyframes spin  {to{transform:rotate(360deg)}}
        @keyframes p1    {0%,100%{transform:scale(1);opacity:.5}50%{transform:scale(1.7);opacity:0}}
        @keyframes p2    {0%,100%{transform:scale(1);opacity:.3}50%{transform:scale(2.4);opacity:0}}
        @keyframes pc    {0%,100%{box-shadow:0 0 10px rgba(0,210,255,.7)}50%{box-shadow:0 0 24px rgba(0,210,255,1)}}
        @keyframes sigIn {from{opacity:0;transform:translateX(-6px)}to{opacity:1;transform:none}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
        @keyframes cardIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
      `}</style>
    </div>
  );
}

const css={
  root:{height:"100vh",width:"100vw",overflow:"hidden",
    background:"radial-gradient(ellipse at 15% 50%,rgba(0,40,80,.55) 0%,#05080f 55%),radial-gradient(ellipse at 85% 10%,rgba(0,70,50,.2) 0%,transparent 50%)",
    fontFamily:"'Outfit',sans-serif",color:"#dde4f0",display:"flex",flexDirection:"column",position:"relative"},
  grid:{position:"fixed",inset:0,zIndex:0,pointerEvents:"none",
    backgroundImage:"linear-gradient(rgba(0,210,255,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(0,210,255,.025) 1px,transparent 1px)",
    backgroundSize:"44px 44px"},
  app:{position:"relative",zIndex:1,height:"100%",display:"flex",flexDirection:"column",padding:"16px 28px 10px"},
  header:{textAlign:"center",marginBottom:14,flexShrink:0},
  logoRow:{display:"flex",alignItems:"center",justifyContent:"center",gap:10,marginBottom:5},
  logoBox:{width:34,height:34,borderRadius:9,display:"flex",alignItems:"center",justifyContent:"center",
    background:"linear-gradient(135deg,rgba(0,210,255,.14),rgba(0,80,160,.1))",
    border:"1px solid rgba(0,210,255,.22)",boxShadow:"0 0 18px rgba(0,210,255,.08)"},
  logoText:{fontSize:22,fontWeight:800,letterSpacing:"-0.5px",color:"#fff"},
  badge:{fontSize:9,fontWeight:700,letterSpacing:2,padding:"2px 7px",borderRadius:4,
    background:"rgba(0,210,255,.1)",border:"1px solid rgba(0,210,255,.28)",color:"#00d2ff",fontFamily:"'Space Mono',monospace"},
  tagline:{fontSize:9,letterSpacing:4,color:"rgba(255,255,255,.22)",fontFamily:"'Space Mono',monospace",marginBottom:10},

  /* tabs */
  tabs:{display:"flex",justifyContent:"center",gap:6,marginTop:8},
  tab:{background:"transparent",border:"1px solid rgba(255,255,255,.1)",color:"rgba(255,255,255,.35)",
    borderRadius:8,padding:"7px 20px",fontSize:12,cursor:"pointer",fontFamily:"'Outfit',sans-serif",
    transition:"all .2s",display:"flex",alignItems:"center",gap:6},
  tabActive:{background:"rgba(0,210,255,.1)",border:"1px solid rgba(0,210,255,.35)",color:"#00d2ff"},
  tabBadge:{background:"rgba(0,210,255,.2)",borderRadius:10,padding:"1px 7px",fontSize:10,fontWeight:700},

  /* workspace */
  workspace:{flex:1,display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,overflow:"hidden",minHeight:0},
  panel:{background:"rgba(255,255,255,.025)",border:"1px solid rgba(255,255,255,.065)",
    borderRadius:16,padding:20,backdropFilter:"blur(22px)",
    display:"flex",flexDirection:"column",gap:14,overflow:"hidden"},
  panelHead:{display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0},
  panelLabel:{fontSize:9,fontWeight:700,letterSpacing:3,color:"rgba(255,255,255,.2)",fontFamily:"'Space Mono',monospace"},
  chip:{fontSize:9,padding:"2px 8px",borderRadius:4,border:"1px solid rgba(0,210,255,.2)",
    color:"rgba(0,210,255,.55)",fontFamily:"'Space Mono',monospace"},

  drop:{flex:1,border:"1.5px dashed rgba(0,210,255,.14)",borderRadius:12,
    display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
    gap:12,cursor:"pointer",transition:"all .2s",padding:24,minHeight:0},
  dropHover:{borderColor:"rgba(0,210,255,.5)",background:"rgba(0,210,255,.03)"},
  dropIcon:{width:60,height:60,borderRadius:14,display:"flex",alignItems:"center",justifyContent:"center",
    border:"1px solid rgba(0,210,255,.18)",background:"rgba(0,210,255,.03)",transition:"all .2s"},
  dropTitle:{fontSize:14,fontWeight:600,color:"rgba(255,255,255,.55)"},
  dropSub:{fontSize:11,color:"rgba(255,255,255,.22)",fontFamily:"'Space Mono',monospace"},

  imgBox:{flex:1,position:"relative",borderRadius:10,overflow:"hidden",minHeight:0},
  img:{width:"100%",height:"100%",objectFit:"cover",display:"block"},
  scanBeam:{position:"absolute",left:0,right:0,height:3,zIndex:3,
    background:"linear-gradient(90deg,transparent,#00d2ff,transparent)",
    boxShadow:"0 0 18px #00d2ff,0 0 36px rgba(0,210,255,.4)",
    animation:"beam 1.5s ease-in-out infinite"},
  scanGrid:{position:"absolute",inset:0,zIndex:2,
    backgroundImage:"linear-gradient(rgba(0,210,255,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(0,210,255,.04) 1px,transparent 1px)",
    backgroundSize:"22px 22px"},
  corner:{position:"absolute",width:14,height:14,zIndex:4,border:"2px solid rgba(0,210,255,.85)"},
  verdictBadge:{position:"absolute",top:10,right:10,zIndex:5,
    fontSize:9,fontWeight:700,letterSpacing:1.5,padding:"4px 10px",borderRadius:6,
    color:"#fff",fontFamily:"'Space Mono',monospace"},
  imgFoot:{position:"absolute",bottom:0,left:0,right:0,zIndex:5,
    background:"rgba(5,8,15,.8)",backdropFilter:"blur(6px)",
    padding:"5px 12px",display:"flex",justifyContent:"space-between"},
  imgName:{fontSize:10,color:"rgba(255,255,255,.45)",fontFamily:"'Space Mono',monospace",
    overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:"75%"},

  prog:{flexShrink:0},
  progRow:{display:"flex",justifyContent:"space-between",marginBottom:6},
  progPhase:{fontSize:10,color:"rgba(0,210,255,.7)",fontFamily:"'Space Mono',monospace"},
  progPct:{fontSize:10,color:"#00d2ff",fontWeight:700,fontFamily:"'Space Mono',monospace"},
  progTrack:{height:3,background:"rgba(255,255,255,.07)",borderRadius:2,position:"relative",overflow:"visible"},
  progBar:{height:"100%",borderRadius:2,transition:"width .15s",background:"linear-gradient(90deg,#00d2ff,#7b2fff)"},
  progDot:{position:"absolute",top:"50%",transform:"translate(-50%,-50%)",width:7,height:7,borderRadius:"50%",
    background:"#00d2ff",boxShadow:"0 0 8px #00d2ff",transition:"left .15s",pointerEvents:"none"},

  errBox:{padding:"9px 14px",borderRadius:8,background:"rgba(255,59,59,.08)",
    border:"1px solid rgba(255,59,59,.2)",fontSize:12,color:"rgba(255,180,180,.9)",flexShrink:0},

  btnRow:{display:"flex",gap:10,justifyContent:"flex-end",flexShrink:0},
  btnClear:{background:"transparent",border:"1px solid rgba(255,255,255,.09)",color:"rgba(255,255,255,.3)",
    borderRadius:8,padding:"9px 18px",fontSize:13,cursor:"pointer",fontFamily:"'Outfit',sans-serif"},
  btnRun:{background:"linear-gradient(135deg,#00d2ff 0%,#7b2fff 100%)",color:"#05080f",border:"none",
    borderRadius:8,padding:"9px 26px",fontSize:13,fontWeight:700,cursor:"pointer",
    fontFamily:"'Outfit',sans-serif",boxShadow:"0 4px 18px rgba(0,210,255,.22)"},
  btnOff:{opacity:.38,cursor:"not-allowed",boxShadow:"none"},
  btnSpinRow:{display:"flex",alignItems:"center",gap:8},
  spin:{width:8,height:8,borderRadius:"50%",border:"2px solid rgba(5,8,15,.3)",borderTopColor:"#05080f",
    display:"inline-block",animation:"spin .7s linear infinite"},

  empty:{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14},
  emptyTitle:{fontSize:15,fontWeight:600,color:"rgba(255,255,255,.35)"},
  emptySub:{fontSize:11,color:"rgba(255,255,255,.18)",textAlign:"center",lineHeight:1.65,fontFamily:"'Space Mono',monospace"},

  pulseWrap:{position:"relative",width:56,height:56,display:"flex",alignItems:"center",justifyContent:"center"},
  pr1:{position:"absolute",inset:0,borderRadius:"50%",border:"1.5px solid rgba(0,210,255,.35)",animation:"p1 1.6s ease-out infinite"},
  pr2:{position:"absolute",inset:0,borderRadius:"50%",border:"1px solid rgba(0,210,255,.2)",animation:"p2 1.6s ease-out infinite .35s"},
  pcore:{width:16,height:16,borderRadius:"50%",background:"rgba(0,210,255,.85)",animation:"pc 1.6s ease-in-out infinite"},

  results:{flex:1,display:"flex",flexDirection:"column",gap:12,overflow:"auto",animation:"fadeUp .4s ease"},
  vCard:{border:"1px solid",borderRadius:12,padding:16,background:"rgba(255,255,255,.02)"},
  vTop:{display:"flex",alignItems:"center",gap:10,marginBottom:12},
  vDot:{width:9,height:9,borderRadius:"50%",flexShrink:0},
  vLabel:{fontSize:11,fontWeight:700,letterSpacing:1.5,fontFamily:"'Space Mono',monospace"},
  vMiddle:{display:"flex",alignItems:"center",gap:16,marginBottom:10},
  vNum:{fontSize:42,fontWeight:800,lineHeight:1,letterSpacing:-2},
  vMeta:{display:"flex",flexDirection:"column",gap:3},
  vMetaLabel:{fontSize:10,color:"rgba(255,255,255,.35)",fontFamily:"'Space Mono',monospace"},
  vMetaSub:{fontSize:9,color:"rgba(255,255,255,.2)",fontFamily:"'Space Mono',monospace"},
  confTrack:{height:4,background:"rgba(255,255,255,.07)",borderRadius:2,overflow:"hidden",marginBottom:8},
  confBar:{height:"100%",borderRadius:2,transition:"width 1.2s cubic-bezier(.16,1,.3,1)"},
  riskRow:{display:"flex",gap:4},
  riskSeg:{flex:1,textAlign:"center",padding:"2px 0",fontSize:8,fontWeight:700,letterSpacing:1.2,
    borderRadius:3,fontFamily:"'Space Mono',monospace",transition:"opacity .3s"},

  sigWrap:{display:"flex",flexDirection:"column",gap:6},
  sigHead:{fontSize:8,letterSpacing:3,color:"rgba(255,255,255,.18)",fontFamily:"'Space Mono',monospace",marginBottom:2},
  sigRow:{display:"flex",alignItems:"center",gap:10,padding:"8px 12px",borderRadius:8,animation:"sigIn .3s ease both"},
  sigDot:{width:7,height:7,borderRadius:"50%",flexShrink:0},
  sigText:{flex:1,fontSize:12,color:"rgba(255,255,255,.72)"},
  sevBadge:{fontSize:8,fontWeight:700,letterSpacing:1.5,border:"1px solid",padding:"1px 7px",
    borderRadius:3,fontFamily:"'Space Mono',monospace"},

  metaGrid:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,paddingTop:10,
    borderTop:"1px solid rgba(255,255,255,.05)"},
  metaCell:{display:"flex",flexDirection:"column",gap:3},
  metaK:{fontSize:8,letterSpacing:2,color:"rgba(255,255,255,.18)",fontFamily:"'Space Mono',monospace",textTransform:"uppercase"},
  metaV:{fontSize:11,color:"rgba(255,255,255,.6)",fontFamily:"'Space Mono',monospace"},

  savedBadge:{textAlign:"center",fontSize:10,color:"rgba(0,210,255,.5)",fontFamily:"'Space Mono',monospace",
    padding:"6px",borderRadius:6,background:"rgba(0,210,255,.05)",border:"1px solid rgba(0,210,255,.1)"},

  /* history tab */
  historyWrap:{flex:1,display:"flex",flexDirection:"column",gap:14,overflow:"hidden",
    background:"rgba(255,255,255,.025)",border:"1px solid rgba(255,255,255,.065)",
    borderRadius:16,padding:20,backdropFilter:"blur(22px)"},
  historyHead:{display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0},
  refreshBtn:{background:"transparent",border:"1px solid rgba(0,210,255,.2)",color:"rgba(0,210,255,.6)",
    borderRadius:6,padding:"5px 14px",fontSize:11,cursor:"pointer",fontFamily:"'Space Mono',monospace"},
  historyGrid:{flex:1,overflow:"auto",display:"flex",flexDirection:"column",gap:10,paddingRight:4},

  /* history card */
  hCard:{border:"1px solid",borderRadius:10,padding:"12px 14px",
    background:"rgba(255,255,255,.02)",animation:"cardIn .3s ease both"},
  hTop:{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8},
  hMeta:{display:"flex",gap:16,marginBottom:8,flexWrap:"wrap"},
  hMetaItem:{fontSize:10,color:"rgba(255,255,255,.35)",fontFamily:"'Space Mono',monospace"},
  hBar:{height:3,background:"rgba(255,255,255,.07)",borderRadius:2,overflow:"hidden"},
  hDel:{background:"transparent",border:"1px solid rgba(255,59,59,.2)",color:"rgba(255,59,59,.5)",
    borderRadius:4,width:22,height:22,cursor:"pointer",fontSize:10,display:"flex",
    alignItems:"center",justifyContent:"center"},

  footer:{textAlign:"center",paddingTop:8,flexShrink:0,fontSize:9,letterSpacing:1.5,
    color:"rgba(255,255,255,.1)",fontFamily:"'Space Mono',monospace"},
};