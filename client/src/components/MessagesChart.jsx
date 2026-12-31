import { useState } from 'react';

const SERIES = [
  { key: 'received', label: 'Received', color: '#6d3fe0' },
  { key: 'sent', label: 'Sent', color: '#c47a0c' },
];
const W = 640, H = 230, LEFT = 30, BOTTOM = 26, TOP = 8, BAR = 18, GAP = 2;

// Dates arrive as plain days in the workspace's time zone, so format them as UTC.
const format = (date, options) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });

function niceMax(value) {
  for (const step of [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) {
    if (step * 4 >= value) return step * 4;
  }
  return Math.ceil(value / 40000) * 40000;
}

// A column with rounded top corners and a flat base.
function column(x, y, height) {
  const r = Math.min(4, height);
  return `M${x} ${y + height}V${y + r}q0 ${-r} ${r} ${-r}h${BAR - 2 * r}q${r} 0 ${r} ${r}V${y + height}z`;
}

export default function MessagesChart({ days }) {
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(...days.flatMap((d) => [d.received, d.sent])));
  const slot = (W - LEFT) / days.length;
  const plot = H - TOP - BOTTOM;
  const y = (v) => TOP + plot * (1 - v / max);

  return (
    <section aria-labelledby="messages-title">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <h2 id="messages-title" className="mr-auto text-xl font-semibold">Messages in the last 7 days</h2>
        {!table && SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-2 text-sm">
            <span className="size-3 rounded-sm" style={{ background: s.color }} />{s.label}
          </span>
        ))}
        <button onClick={() => setTable(!table)} className="rounded px-1 text-sm font-medium text-violet-deep underline-offset-4 hover:underline">
          {table ? 'Show chart' : 'Show table'}
        </button>
      </div>

      {table ? (
        <table className="mt-3 w-full text-left tabular-nums">
          <thead className="text-sm text-muted">
            <tr><th className="py-1 font-medium">Day</th>{SERIES.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.label}</th>)}</tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date} className="border-t border-line">
                <td className="py-1">{format(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                {SERIES.map((s) => <td key={s.key} className="py-1 text-right">{d[s.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative mt-3" onMouseLeave={() => setActive(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="group" aria-label="Messages received and sent each day">
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <line x1={LEFT} x2={W} y1={y((max / 4) * i)} y2={y((max / 4) * i)} stroke="#e3dfee" />
                <text x={LEFT - 8} y={y((max / 4) * i) + 4} textAnchor="end" className="text-[12px] max-sm:text-[20px]" fill="#665f7c">{(max / 4) * i}</text>
              </g>
            ))}
            {days.map((d, i) => {
              const x = LEFT + slot * i;
              const start = x + slot / 2 - BAR - GAP / 2;
              return (
                <g key={d.date} tabIndex={0} role="img"
                  aria-label={`${format(d.date, { weekday: 'long' })}: ${d.received} received, ${d.sent} sent`}
                  onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
                  <rect x={x} y={0} width={slot} height={H} rx="6" fill={active === i ? '#f5f3fb' : 'transparent'} style={{ mixBlendMode: 'multiply' }} />
                  {SERIES.map((s, j) => d[s.key] > 0 && (
                    <path key={s.key} d={column(start + j * (BAR + GAP), y(d[s.key]), y(0) - y(d[s.key]))} fill={s.color} />
                  ))}
                  <text x={x + slot / 2} y={H - 8} textAnchor="middle" className="text-[13px] max-sm:text-[21px]" fill="#665f7c">
                    {i === days.length - 1 ? 'Today' : format(d.date, { weekday: 'short' })}
                  </text>
                </g>
              );
            })}
          </svg>
          {active !== null && (
            <div className="pointer-events-none absolute top-0 rounded-lg bg-ink px-3 py-2 text-sm whitespace-nowrap text-white"
              style={{
                left: `${((LEFT + slot * (active + 0.5)) / W) * 100}%`,
                transform: active < 3 ? 'translateX(28px)' : 'translateX(calc(-100% - 28px))',
              }}>
              <p className="font-medium">{format(days[active].date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
              <p>{days[active].received} received</p>
              <p>{days[active].sent} sent</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
