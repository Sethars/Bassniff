"use client";

import { useEffect, useRef, useState } from "react";

export type MarketSeries = { id: string; name: string; total: number; values: number[] };
const colors = ["#3b6f98", "#ab6045", "#537948", "#8c61a1", "#96721d", "#318484"];
const dateLabel = (value: string) => new Date(value + "T00:00:00+07:00").toLocaleDateString("id-ID",{day:"numeric",month:"short",timeZone:"Asia/Jakarta"});

export function MarketLineChart({ title, dates, series, unit, choose }: {
  title: string; dates: string[]; series: MarketSeries[]; unit: string; choose: (id: string)=>void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width,setWidth] = useState(600);
  useEffect(()=>{
    if (!container.current) return;
    const observer = new ResizeObserver(entries=>setWidth(Math.max(220,Math.round(entries[0].contentRect.width))));
    observer.observe(container.current);
    return ()=>observer.disconnect();
  },[]);
  const height = 270, left = 36, right = width - 16, top = 18, bottom = height - 40;
  const displayedSeries=series.length?series:[{id:"__no_matches__",name:"Hasil cocok",total:0,values:dates.map(()=>0)}];
  const maximum = Math.max(1,...displayedSeries.flatMap(item=>item.values));
  const step = Math.max(1,Math.ceil(maximum / 4));
  const ceiling = Math.ceil(maximum / step) * step;
  const ticks = Array.from({length: ceiling / step + 1},(_,index)=>index * step);
  const x = (index: number) => dates.length <= 1 ? (left + right) / 2 : left + index * (right - left) / (dates.length - 1);
  const y = (value: number) => bottom - value / ceiling * (bottom - top);
  const labelCount = Math.min(dates.length,width < 420 ? 3 : 5);
  const labelIndices = new Set(Array.from({length:labelCount},(_,index)=>Math.round(index * (dates.length - 1) / Math.max(1,labelCount - 1))));
  return <figure className="market-line-chart">
    <p className="market-chart-unit">{unit} per hari</p>
    <div ref={container} className="market-chart-canvas">
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title + ". Sumbu horizontal: tanggal publikasi dalam WIB. Sumbu vertikal: " + unit.toLowerCase() + ". Data harian tersedia pada tabel di bawah."}>
        {ticks.map(tick=><g key={tick}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="market-chart-grid"/>
          <text x={left - 8} y={y(tick) + 4} textAnchor="end">{tick}</text></g>)}
        {dates.map((date,index)=>labelIndices.has(index) && <text key={date} x={x(index)} y={bottom + 24}
          textAnchor={index === 0 ? "start" : index === dates.length - 1 ? "end" : "middle"}>{dateLabel(date)}</text>)}
        {displayedSeries.map((item,index)=><g key={item.id}>
          <polyline points={item.values.map((value,i)=>`${x(i)},${y(value)}`).join(" ")} fill="none" stroke={colors[index % colors.length]} strokeWidth="2.5" strokeLinejoin="round" strokeDasharray={series.length?undefined:"5 4"}/>
          {item.values.map((value,i)=><circle key={dates[i]} cx={x(i)} cy={y(value)} r="3.5" fill={colors[index % colors.length]} stroke="var(--paper)" strokeWidth="1">
            <title>{item.name} · {dateLabel(dates[i])} · {value} {unit.toLowerCase()}</title>
          </circle>)}
        </g>)}
      </svg>
    </div>
    <figcaption>Tanggal publikasi (WIB) · {series.length?"Klik nama pada legenda untuk melihat sumber.":"Belum ada hasil cocok. Garis putus-putus menunjukkan nilai nol."}</figcaption>
    <div className="market-chart-legend">{series.map((item,index)=><button className="market-series-button" type="button" key={item.id}
      onClick={()=>choose(item.id)} aria-label={item.name + ": " + item.total + " " + unit.toLowerCase() + " selama periode ini. Lihat sumber"}>
      <span className="market-series-swatch" style={{background:colors[index % colors.length]}} aria-hidden="true"/>
      <span>{item.name}</span><strong>{item.total} {unit.toLowerCase()}</strong>
    </button>)}</div>
    <details className="market-chart-data"><summary>Lihat data harian</summary><div className="table-scroll"><table>
      <caption>{title} · {unit} per hari</caption>
      <thead><tr><th scope="col">Tanggal (WIB)</th>{displayedSeries.map(item=><th scope="col" key={item.id}>{item.name}</th>)}</tr></thead>
      <tbody>{dates.map((date,index)=><tr key={date}><th scope="row">{dateLabel(date)}</th>{displayedSeries.map(item=><td key={item.id}>{item.values[index]}</td>)}</tr>)}</tbody>
    </table></div></details>
  </figure>;
}
