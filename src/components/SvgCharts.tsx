import { useState } from 'react';

export function ScoreDistributionSvg({
  data,
}: {
  data: { label: string; count: number }[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxCount = Math.max(1, ...data.map((d) => d.count));
  const width = 560;
  const height = 220;
  const padL = 32;
  const padR = 16;
  const padT = 20;
  const padB = 34;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;
  const barStep = chartW / Math.max(1, data.length);
  const barW = Math.min(44, barStep * 0.62);

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full overflow-visible"
        role="img"
        aria-label="Biểu đồ phân bố điểm thi"
      >
        {Array.from(
          new Set(maxCount === 1 ? [0, 1] : [0, Math.round(maxCount / 2), maxCount])
        ).map((tickVal) => {
          const ratio = tickVal / maxCount;
          const y = padT + chartH * (1 - ratio);
          return (
            <g key={tickVal}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={tickVal === 0 ? undefined : '3 3'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] tabular-nums"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {data.map((item, idx) => {
          const x = padL + idx * barStep + (barStep - barW) / 2;
          const barH = (item.count / maxCount) * chartH;
          const y = padT + chartH - barH;
          const isHigh = idx >= 4;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={Math.max(padT, y)}
                width={barW}
                height={Math.max(2, barH)}
                rx={4}
                fill={
                  item.count === 0
                    ? '#F1F5F9'
                    : isHovered
                      ? '#8F0D12'
                      : isHigh
                        ? '#B11116'
                        : '#CBD5E1'
                }
              />
              {item.count > 0 && (
                <text
                  x={x + barW / 2}
                  y={Math.max(12, y - 6)}
                  textAnchor="middle"
                  className="fill-slate-700 text-[11px] font-semibold tabular-nums"
                >
                  {item.count}
                </text>
              )}
              <text
                x={x + barW / 2}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[11px] tabular-nums"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PassRateRingSvg({
  passRate,
  totalAttempts,
}: {
  passRate: number;
  totalAttempts: number;
}) {
  const size = 148;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, passRate));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-6">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="shrink-0"
        role="img"
        aria-label={`Tỉ lệ đạt ${clamped}%`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#F1F5F9"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#B11116"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text
          x="50%"
          y="48%"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-slate-900 text-2xl font-bold tabular-nums"
        >
          {clamped}%
        </text>
        <text
          x="50%"
          y="67%"
          textAnchor="middle"
          className="fill-slate-500 text-[11px]"
        >
          Tỉ lệ đạt
        </text>
      </svg>

      <div className="space-y-2 text-sm">
        <div>
          <p className="text-xs text-slate-500">Tổng lượt thi đã chấm</p>
          <p className="font-mono-num text-xl font-bold text-slate-900">{totalAttempts}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Đạt chuẩn (≥ 5.0/10)</p>
          <p className="font-mono-num text-base font-semibold text-[#B11116]">{clamped}%</p>
        </div>
      </div>
    </div>
  );
}

export function ScoreTrendSvg({
  data,
}: {
  data: { label: string; avgScore: number; attempts: number }[];
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-sm text-slate-400">
        Chưa có dữ liệu xu hướng điểm.
      </div>
    );
  }

  const width = 520;
  const height = 200;
  const padL = 32;
  const padR = 20;
  const padT = 18;
  const padB = 32;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const points = data.map((d, i) => {
    const x =
      data.length === 1
        ? padL + chartW / 2
        : padL + (i / (data.length - 1)) * chartW;
    const y = padT + chartH - (Math.max(0, Math.min(10, d.avgScore)) / 10) * chartH;
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x} ${padT + chartH} L ${points[0].x} ${padT + chartH} Z`
      : '';

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-48 w-full overflow-visible"
      role="img"
      aria-label="Biểu đồ xu hướng điểm trung bình"
    >
      <defs>
        <linearGradient id="nauTrendFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B11116" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#B11116" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {[0, 5, 10].map((v) => {
        const y = padT + chartH - (v / 10) * chartH;
        return (
          <g key={v}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="#E2E8F0"
              strokeDasharray={v === 0 ? undefined : '3 3'}
            />
            <text
              x={padL - 8}
              y={y + 4}
              textAnchor="end"
              className="fill-slate-400 text-[11px] tabular-nums"
            >
              {v}
            </text>
          </g>
        );
      })}

      {areaPath && <path d={areaPath} fill="url(#nauTrendFill)" />}
      {points.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke="#B11116"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {points.map((p) => (
        <g key={p.label}>
          <circle cx={p.x} cy={p.y} r={4.5} fill="#FFFFFF" stroke="#B11116" strokeWidth={2.5} />
          <text
            x={p.x}
            y={p.y - 10}
            textAnchor="middle"
            className="fill-slate-800 text-[11px] font-semibold tabular-nums"
          >
            {p.avgScore}
          </text>
          <text
            x={p.x}
            y={height - 10}
            textAnchor="middle"
            className="fill-slate-500 text-[11px] tabular-nums"
          >
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
