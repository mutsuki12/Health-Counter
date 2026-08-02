import { useState, useEffect } from "react";

const STORAGE_KEY = "health-log-v2";
const MONTHS_JP = ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"];
const WEEKDAYS = ["日","月","火","水","木","金","土"];

const getDaysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
const toDateKey = (y, m, d) => `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
const nowObj = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; };
const nowTime = () => { const n = new Date(); return `${String(n.getHours()).padStart(2,"0")}:${String(n.getMinutes()).padStart(2,"0")}`; };

const fmtInterval = (mins) => {
  if (mins < 60) return `${mins}分`;
  if (mins < 1440) { const h = Math.floor(mins/60), m = mins%60; return m ? `${h}時間${m}分` : `${h}時間`; }
  const d = Math.floor(mins/1440), rem = mins%1440, h = Math.floor(rem/60), m = rem%60;
  if (!h && !m) return `${d}日`;
  if (!m) return `${d}日${h}時間`;
  return `${d}日${h}時間${m}分`;
};

const medal = (i) => i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i+1}`;

export default function App() {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("calendar");
  const [viewYear, setViewYear] = useState(nowObj().y);
  const [viewMonth, setViewMonth] = useState(nowObj().m);
  const [modal, setModal] = useState(null);
  const [addMode, setAddMode] = useState(false);
  const [editEntry, setEditEntry] = useState(null);
  const [inputTime, setInputTime] = useState("");
  const [inputNote, setInputNote] = useState("");
  const [elapsed, setElapsed] = useState(0);

  // Last entry datetime string
  const getLastDatetime = (d) => {
    const all = [];
    Object.entries(d).forEach(([dateKey, entries]) => {
      entries.forEach(e => all.push(`${dateKey}T${e.time}`));
    });
    if (all.length === 0) return null;
    return all.sort().at(-1);
  };

  const fmtElapsed = (secs) => {
    if (secs < 0) secs = 0;
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}日`);
    if (h > 0) parts.push(`${h}時間`);
    if (m > 0) parts.push(`${m}分`);
    parts.push(`${s}秒`);
    return parts.join(" ");
  };

  useEffect(() => {
    const tick = () => {
      setData(prev => {
        const last = getLastDatetime(prev);
        if (last) {
          const secs = Math.floor((Date.now() - new Date(last).getTime()) / 1000);
          setElapsed(secs);
        } else {
          setElapsed(-1);
        }
        return prev;
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    (async () => {
      try { const res = await window.storage.get(STORAGE_KEY); if (res?.value) setData(JSON.parse(res.value)); } catch (_) {}
      setLoading(false);
    })();
  }, []);

  const persist = async (newData) => {
    try { await window.storage.set(STORAGE_KEY, JSON.stringify(newData)); } catch (_) {}
    setData(newData);
    const last = getLastDatetime(newData);
    if (last) setElapsed(Math.floor((Date.now() - new Date(last).getTime()) / 1000));
    else setElapsed(-1);
  };

  const allEntries = () => {
    const arr = [];
    Object.entries(data).forEach(([dateKey, entries]) => {
      entries.forEach(e => arr.push({ dateKey, ...e, datetime: `${dateKey}T${e.time}` }));
    });
    return arr.sort((a, b) => a.datetime.localeCompare(b.datetime));
  };

  const intervals = () => {
    const sorted = allEntries();
    const result = [];
    for (let i = 1; i < sorted.length; i++) {
      const prev = new Date(sorted[i-1].datetime);
      const curr = new Date(sorted[i].datetime);
      const mins = Math.round((curr - prev) / 60000);
      result.push({ from: sorted[i-1], to: sorted[i], mins });
    }
    return result;
  };

  const openDay = (d) => {
    const dateKey = toDateKey(viewYear, viewMonth, d);
    setModal({ dateKey, d, entries: [...(data[dateKey] || [])] });
    setAddMode(false); setEditEntry(null);
  };

  const closeModal = () => { setModal(null); setAddMode(false); setEditEntry(null); };

  const startAdd = () => { setInputTime(nowTime()); setInputNote(""); setAddMode(true); setEditEntry(null); };
  const confirmAdd = () => {
    if (!inputTime) return;
    const newEntry = { id: Date.now().toString(), time: inputTime, note: inputNote };
    const existing = data[modal.dateKey] || [];
    const updated = { ...data, [modal.dateKey]: [...existing, newEntry].sort((a,b) => a.time.localeCompare(b.time)) };
    persist(updated);
    setModal({ ...modal, entries: updated[modal.dateKey] });
    setAddMode(false);
  };

  const startEdit = (entry) => { setEditEntry(entry); setInputTime(entry.time); setInputNote(entry.note); setAddMode(false); };
  const confirmEdit = () => {
    const updated = { ...data, [modal.dateKey]: (data[modal.dateKey] || []).map(e => e.id === editEntry.id ? { ...e, time: inputTime, note: inputNote } : e).sort((a,b) => a.time.localeCompare(b.time)) };
    persist(updated);
    setModal({ ...modal, entries: updated[modal.dateKey] });
    setEditEntry(null);
  };

  const deleteEntry = (id) => {
    const newEntries = (data[modal.dateKey] || []).filter(e => e.id !== id);
    const updated = { ...data };
    if (newEntries.length === 0) delete updated[modal.dateKey]; else updated[modal.dateKey] = newEntries;
    persist(updated);
    setModal({ ...modal, entries: newEntries });
  };

  const t = nowObj();
  const monthPrefix = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}`;
  const monthTotal = Object.entries(data).filter(([k]) => k.startsWith(monthPrefix)).reduce((s,[,v]) => s+v.length, 0);
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const isCurrentMonth = viewYear === t.y && viewMonth === t.m;
  const elapsedDays = isCurrentMonth ? t.d : daysInMonth;
  const weeklyAvg = elapsedDays > 0 ? ((monthTotal / elapsedDays) * 7).toFixed(1) : "0.0";

  const barData = Array.from({length:6},(_,i) => {
    let m = viewMonth - 5 + i, y = viewYear;
    while (m < 0) { m += 12; y--; }
    const pref = `${y}-${String(m+1).padStart(2,"0")}`;
    const cnt = Object.entries(data).filter(([k]) => k.startsWith(pref)).reduce((s,[,v]) => s+v.length, 0);
    return { label: MONTHS_JP[m], cnt };
  });
  const maxBar = Math.max(...barData.map(b => b.cnt), 1);

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  const isToday = (d) => d === t.d && viewMonth === t.m && viewYear === t.y;

  const prevMonth = () => viewMonth === 0 ? (setViewMonth(11), setViewYear(y => y-1)) : setViewMonth(m => m-1);
  const nextMonth = () => viewMonth === 11 ? (setViewMonth(0), setViewYear(y => y+1)) : setViewMonth(m => m+1);

  const ivs = intervals().sort((a,b) => b.mins - a.mins);

  const S = {
    wrap: { minHeight:"100vh", background:"#0f172a", fontFamily:"'Helvetica Neue',system-ui,sans-serif", color:"#e2e8f0", paddingBottom:40 },
    card: { background:"#1e293b", borderRadius:14, padding:"16px 18px", border:"1px solid #334155" },
    btn: (c) => ({ background:c||"#334155", border:"none", borderRadius:10, color:"#fff", cursor:"pointer", fontSize:13, fontWeight:600, padding:"10px 16px" }),
    tabBtn: (active) => ({ flex:1, padding:"10px", background:active?"#0ea5e9":"#1e293b", border:active?"none":"1px solid #334155", borderRadius:10, color:active?"#fff":"#64748b", cursor:"pointer", fontSize:13, fontWeight:600 }),
    input: { background:"#0f172a", border:"1px solid #334155", borderRadius:10, color:"#e2e8f0", fontSize:14, padding:"10px 12px", outline:"none", width:"100%", boxSizing:"border-box", fontFamily:"inherit" },
  };

  if (loading) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",background:"#0f172a",color:"#64748b"}}>読み込み中...</div>;

  return (
    <div style={S.wrap}>
      <div style={{background:"linear-gradient(135deg,#1e293b,#0f172a)",borderBottom:"1px solid #1e293b",padding:"18px 20px 14px"}}>
        <div style={{maxWidth:480,margin:"0 auto"}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:4}}>
            <span style={{fontSize:20}}>📋</span>
            <h1 style={{margin:0,fontSize:18,fontWeight:700,color:"#f1f5f9"}}>健康ログ</h1>
          </div>
          <p style={{margin:0,fontSize:12,color:"#475569"}}>プライベートな記録 • すべてデバイスに保存</p>
        </div>
      </div>

      <div style={{maxWidth:480,margin:"0 auto",padding:"0 16px"}}>
        <div style={{display:"flex",gap:8,marginTop:16}}>
          <button style={S.tabBtn(tab==="calendar")} onClick={() => setTab("calendar")}>📅 カレンダー</button>
          <button style={S.tabBtn(tab==="ranking")} onClick={() => setTab("ranking")}>🏆 間隔ランキング</button>
        </div>

        {tab === "calendar" && <>
          {/* Elapsed time since last record */}
          <div style={{...S.card, marginTop:14, background:"linear-gradient(135deg,#0f2744,#1e293b)", border:"1px solid #1e4976", textAlign:"center", padding:"20px 18px"}}>
            <div style={{fontSize:11,color:"#60a5fa",marginBottom:10,textTransform:"uppercase",letterSpacing:"1px",fontWeight:600}}>前回から経過した時間</div>
            {elapsed < 0 ? (
              <div style={{fontSize:16,color:"#475569"}}>記録がありません</div>
            ) : (
              <>
                <div style={{display:"flex",alignItems:"baseline",justifyContent:"center",gap:4,flexWrap:"wrap"}}>
                  {(() => {
                    const d = Math.floor(elapsed / 86400);
                    const h = Math.floor((elapsed % 86400) / 3600);
                    const m = Math.floor((elapsed % 3600) / 60);
                    const s = elapsed % 60;
                    return [
                      d > 0 && <span key="d"><span style={{fontSize:36,fontWeight:900,color:"#38bdf8",fontVariantNumeric:"tabular-nums"}}>{d}</span><span style={{fontSize:14,color:"#60a5fa",marginRight:6}}>日</span></span>,
                      (d > 0 || h > 0) && <span key="h"><span style={{fontSize:36,fontWeight:900,color:"#38bdf8",fontVariantNumeric:"tabular-nums"}}>{h}</span><span style={{fontSize:14,color:"#60a5fa",marginRight:6}}>時間</span></span>,
                      (d > 0 || h > 0 || m > 0) && <span key="m"><span style={{fontSize:36,fontWeight:900,color:"#38bdf8",fontVariantNumeric:"tabular-nums"}}>{m}</span><span style={{fontSize:14,color:"#60a5fa",marginRight:6}}>分</span></span>,
                      <span key="s"><span style={{fontSize:36,fontWeight:900,color:"#7dd3fc",fontVariantNumeric:"tabular-nums"}}>{String(s).padStart(2,"0")}</span><span style={{fontSize:14,color:"#60a5fa"}}>秒</span></span>,
                    ];
                  })()}
                </div>
                <div style={{fontSize:10,color:"#334155",marginTop:8}}>
                  最終記録: {(() => { const last = getLastDatetime(data); return last ? last.replace("T"," ") : ""; })()}
                </div>
              </>
            )}
          </div>

          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginTop:12}}>
            <div style={S.card}>
              <div style={{fontSize:11,color:"#64748b",marginBottom:6,textTransform:"uppercase",letterSpacing:"0.5px"}}>今月の合計</div>
              <div style={{fontSize:32,fontWeight:800,color:"#38bdf8",lineHeight:1}}>{monthTotal}</div>
              <div style={{fontSize:11,color:"#475569",marginTop:4}}>回</div>
            </div>
            <div style={S.card}>
              <div style={{fontSize:11,color:"#64748b",marginBottom:6,textTransform:"uppercase",letterSpacing:"0.5px"}}>週平均</div>
              <div style={{fontSize:32,fontWeight:800,color:"#34d399",lineHeight:1}}>{weeklyAvg}</div>
              <div style={{fontSize:11,color:"#475569",marginTop:4}}>回/週</div>
            </div>
          </div>

          <div style={{...S.card,marginTop:12}}>
            <div style={{fontSize:12,color:"#64748b",marginBottom:14,fontWeight:600}}>過去6ヶ月</div>
            <div style={{display:"flex",alignItems:"flex-end",gap:6,height:60}}>
              {barData.map((b,i) => {
                const isLast = i === barData.length - 1;
                const pct = b.cnt / maxBar;
                return (
                  <div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                    <div style={{width:"100%",height:44,display:"flex",alignItems:"flex-end"}}>
                      <div style={{width:"100%",height:`${Math.max(pct*44, b.cnt>0?4:0)}px`,background:isLast?"#38bdf8":"#334155",borderRadius:"4px 4px 2px 2px"}}/>
                    </div>
                    <div style={{fontSize:9,color:isLast?"#38bdf8":"#475569"}}>{b.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{...S.card,marginTop:12}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16}}>
              <button onClick={prevMonth} style={{background:"none",border:"none",color:"#64748b",fontSize:20,cursor:"pointer",padding:"4px 8px"}}>‹</button>
              <span style={{fontWeight:700,fontSize:15,color:"#f1f5f9"}}>{viewYear}年 {MONTHS_JP[viewMonth]}</span>
              <button onClick={nextMonth} style={{background:"none",border:"none",color:"#64748b",fontSize:20,cursor:"pointer",padding:"4px 8px"}}>›</button>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",marginBottom:8}}>
              {WEEKDAYS.map((w,i) => <div key={w} style={{textAlign:"center",fontSize:11,fontWeight:600,color:i===0?"#f87171":i===6?"#60a5fa":"#475569",padding:"4px 0"}}>{w}</div>)}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4}}>
              {cells.map((d,i) => {
                if (!d) return <div key={i}/>;
                const key = toDateKey(viewYear, viewMonth, d);
                const cnt = (data[key] || []).length;
                const isTod = isToday(d);
                return (
                  <button key={i} onClick={() => openDay(d)} style={{background:cnt>0?"rgba(56,189,248,0.12)":isTod?"#1e3a4f":"transparent",border:isTod?"1.5px solid #38bdf8":"1.5px solid transparent",borderRadius:10,padding:"8px 4px",cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
                    <span style={{fontSize:13,fontWeight:isTod?700:400,color:isTod?"#38bdf8":"#cbd5e1"}}>{d}</span>
                    {cnt > 0 && <span style={{fontSize:10,fontWeight:700,color:"#38bdf8",background:"rgba(56,189,248,0.2)",borderRadius:6,padding:"1px 5px",lineHeight:1.4}}>{cnt}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{display:"flex",gap:16,marginTop:12,padding:"0 4px"}}>
            <div style={{display:"flex",alignItems:"center",gap:6}}><div style={{width:10,height:10,borderRadius:3,background:"rgba(56,189,248,0.3)",border:"1px solid #38bdf8"}}/><span style={{fontSize:11,color:"#64748b"}}>記録あり</span></div>
            <div style={{display:"flex",alignItems:"center",gap:6}}><div style={{width:10,height:10,borderRadius:3,border:"1.5px solid #38bdf8"}}/><span style={{fontSize:11,color:"#64748b"}}>今日</span></div>
          </div>
        </>}

        {tab === "ranking" && <>
          {ivs.length > 0 && (
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginTop:14}}>
              {[
                {label:"最長間隔",val:fmtInterval(ivs[0].mins),color:"#fbbf24"},
                {label:"最短間隔",val:fmtInterval(ivs[ivs.length-1].mins),color:"#34d399"},
                {label:"平均間隔",val:fmtInterval(Math.round(ivs.reduce((s,v)=>s+v.mins,0)/ivs.length)),color:"#38bdf8"},
              ].map(c => (
                <div key={c.label} style={{...S.card,padding:"12px 10px",textAlign:"center"}}>
                  <div style={{fontSize:9,color:"#64748b",marginBottom:6,textTransform:"uppercase",letterSpacing:"0.5px"}}>{c.label}</div>
                  <div style={{fontSize:14,fontWeight:800,color:c.color}}>{c.val}</div>
                </div>
              ))}
            </div>
          )}

          <div style={{...S.card,marginTop:12}}>
            <div style={{fontSize:13,color:"#f1f5f9",marginBottom:4,fontWeight:700}}>間隔ランキング（長い順）</div>
            <div style={{fontSize:11,color:"#475569",marginBottom:16}}>全記録間の経過時間 • 合計 {ivs.length} 件</div>
            {ivs.length === 0 && <div style={{textAlign:"center",color:"#475569",padding:"32px 0",fontSize:14}}>記録が2件以上あると表示されます</div>}
            {ivs.map((iv,i) => (
              <div key={i} style={{display:"flex",alignItems:"center",gap:12,padding:"12px 0",borderBottom:i<ivs.length-1?"1px solid #0f172a":"none"}}>
                <div style={{fontSize:i<3?20:13,fontWeight:700,color:i===0?"#fbbf24":i===1?"#94a3b8":i===2?"#b45309":"#475569",minWidth:28,textAlign:"center"}}>{medal(i)}</div>
                <div style={{flex:1}}>
                  <div style={{fontSize:17,fontWeight:800,color:i===0?"#fbbf24":i===1?"#e2e8f0":i===2?"#fb923c":"#94a3b8"}}>{fmtInterval(iv.mins)}</div>
                  <div style={{fontSize:10,color:"#475569",marginTop:3}}>{iv.from.dateKey} {iv.from.time} → {iv.to.dateKey} {iv.to.time}</div>
                </div>
              </div>
            ))}
          </div>
        </>}
      </div>

      {modal && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.75)",display:"flex",alignItems:"flex-end",justifyContent:"center",zIndex:100,backdropFilter:"blur(4px)"}} onClick={closeModal}>
          <div style={{background:"#1e293b",borderRadius:"20px 20px 0 0",padding:"24px 20px 40px",width:"100%",maxWidth:480,border:"1px solid #334155",maxHeight:"80vh",overflowY:"auto"}} onClick={e => e.stopPropagation()}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
              <div>
                <div style={{fontSize:13,color:"#64748b"}}>{viewYear}年{MONTHS_JP[viewMonth]}{modal.d}日</div>
                <div style={{fontSize:20,fontWeight:800,color:"#38bdf8"}}>{modal.entries.length}件の記録</div>
              </div>
              <button onClick={closeModal} style={{background:"#334155",border:"none",borderRadius:8,color:"#94a3b8",padding:"6px 12px",cursor:"pointer",fontSize:18}}>✕</button>
            </div>

            {modal.entries.length === 0 && !addMode && (
              <div style={{textAlign:"center",color:"#475569",padding:"20px 0",fontSize:13}}>この日の記録はありません</div>
            )}

            {modal.entries.map(e => (
              <div key={e.id} style={{background:"#0f172a",borderRadius:12,padding:"12px 14px",marginBottom:10}}>
                {editEntry?.id === e.id ? (
                  <>
                    <div style={{marginBottom:10}}>
                      <div style={{fontSize:11,color:"#64748b",marginBottom:6}}>時刻</div>
                      <input type="time" value={inputTime} onChange={ev => setInputTime(ev.target.value)} style={{...S.input,marginBottom:8}}/>
                      <div style={{fontSize:11,color:"#64748b",marginBottom:6}}>メモ（任意）</div>
                      <input type="text" value={inputNote} onChange={ev => setInputNote(ev.target.value)} placeholder="メモを入力..." style={S.input}/>
                    </div>
                    <div style={{display:"flex",gap:8}}>
                      <button onClick={() => setEditEntry(null)} style={{...S.btn(),flex:1}}>キャンセル</button>
                      <button onClick={confirmEdit} style={{...S.btn("#0ea5e9"),flex:1}}>保存</button>
                    </div>
                  </>
                ) : (
                  <div style={{display:"flex",alignItems:"center",gap:12}}>
                    <div style={{fontSize:22,fontWeight:800,color:"#38bdf8",minWidth:52}}>{e.time}</div>
                    <div style={{flex:1}}>
                      {e.note ? <div style={{fontSize:12,color:"#94a3b8"}}>{e.note}</div> : <div style={{fontSize:12,color:"#334155"}}>メモなし</div>}
                    </div>
                    <button onClick={() => startEdit(e)} style={{background:"none",border:"none",color:"#64748b",cursor:"pointer",fontSize:16,padding:"4px"}}>✏️</button>
                    <button onClick={() => deleteEntry(e.id)} style={{background:"none",border:"none",color:"#ef4444",cursor:"pointer",fontSize:16,padding:"4px"}}>🗑️</button>
                  </div>
                )}
              </div>
            ))}

            {addMode ? (
              <div style={{background:"#0f172a",borderRadius:12,padding:"14px",marginBottom:12,border:"1px solid #38bdf8"}}>
                <div style={{fontSize:11,color:"#64748b",marginBottom:6}}>時刻</div>
                <input type="time" value={inputTime} onChange={e => setInputTime(e.target.value)} style={{...S.input,marginBottom:10}}/>
                <div style={{fontSize:11,color:"#64748b",marginBottom:6}}>メモ（任意）</div>
                <input type="text" value={inputNote} onChange={e => setInputNote(e.target.value)} placeholder="メモを入力..." style={{...S.input,marginBottom:12}}/>
                <div style={{display:"flex",gap:8}}>
                  <button onClick={() => setAddMode(false)} style={{...S.btn(),flex:1}}>キャンセル</button>
                  <button onClick={confirmAdd} style={{...S.btn("#0ea5e9"),flex:1}}>追加</button>
                </div>
              </div>
            ) : (
              <button onClick={startAdd} style={{width:"100%",padding:"14px",background:"rgba(14,165,233,0.1)",border:"1.5px dashed #0ea5e9",borderRadius:12,color:"#38bdf8",fontSize:14,fontWeight:600,cursor:"pointer",marginTop:4}}>
                ＋ この日に記録を追加
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
