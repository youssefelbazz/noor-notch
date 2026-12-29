import React from "react";
import { SystemMetrics } from "../types";

interface SystemTabProps {
  metrics: SystemMetrics;
  history: {
    cpu: number[];
    gpu: number[];
    ram: number[];
    net: number[];
  };
}

const Sparkline: React.FC<{
  data: number[];
  stroke: string;
  fill: string;
  max?: number;
}> = ({ data, stroke, fill, max }) => {
  const width = 40;
  const height = 24;
  const values = data.length >= 2 ? data : [0, 0];
  const peak = max ?? Math.max(10, ...values);

  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - Math.min(1, Math.max(0, v / peak)) * (height - 4) - 2;
    return [x, y] as const;
  });

  const linePath = pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L${width},${height} L0,${height} Z`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
      <path d={areaPath} fill={fill} />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const SystemTab: React.FC<SystemTabProps> = ({ metrics, history }) => {
  return (
    <div className="grid grid-cols-4 gap-2 pt-1" dir="ltr">
      {/* CPU Card */}
      <div className="apple-card p-2.5 flex flex-col justify-between h-[106px]">
        <div>
          <div className="text-[11px] text-[#8e8e93] font-medium">CPU</div>
          <div className="text-[20px] font-semibold tracking-tight text-white tabular-nums mt-0.5 leading-none">
            {metrics.cpu}%
          </div>
        </div>
        <div className="flex justify-end">
          <Sparkline
            data={history.cpu}
            stroke="#5ea2ff"
            fill="rgba(94, 162, 255, 0.22)"
            max={100}
          />
        </div>
      </div>

      {/* GPU Card */}
      <div className="apple-card p-2.5 flex flex-col justify-between h-[106px]">
        <div>
          <div className="text-[11px] text-[#8e8e93] font-medium">GPU</div>
          <div className="text-[20px] font-semibold tracking-tight text-white tabular-nums mt-0.5 leading-none">
            {metrics.gpu}%
          </div>
        </div>
        <div className="flex justify-end">
          <Sparkline
            data={history.gpu}
            stroke="#bf5af2"
            fill="rgba(191, 90, 242, 0.22)"
            max={100}
          />
        </div>
      </div>

      {/* Memory Card */}
      <div className="apple-card p-2.5 flex flex-col justify-between h-[106px]">
        <div>
          <div className="text-[11px] text-[#8e8e93] font-medium">RAM</div>
          <div className="text-[20px] font-semibold tracking-tight text-white tabular-nums mt-0.5 leading-none">
            {metrics.ram}%
          </div>
        </div>
        <div className="flex justify-end">
          <Sparkline
            data={history.ram}
            stroke="#30d158"
            fill="rgba(48, 209, 88, 0.22)"
            max={100}
          />
        </div>
      </div>

      {/* Network Card */}
      <div className="apple-card p-2.5 flex flex-col justify-between h-[106px]">
        <div>
          <div className="text-[11px] text-[#8e8e93] font-medium">Net</div>
          <div className="mt-1 space-y-0.5 text-[10px] font-semibold tabular-nums leading-tight">
            <div className="text-white flex items-center gap-0.5 truncate">
              <span className="text-[#8e8e93]">↓</span>
              <span>{metrics.downloadKbps}</span>
            </div>
            <div className="text-[#8e8e93] flex items-center gap-0.5 truncate font-medium">
              <span>↑</span>
              <span>{metrics.uploadKbps}</span>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <Sparkline
            data={history.net}
            stroke="#ff9f0a"
            fill="rgba(255, 159, 10, 0.22)"
          />
        </div>
      </div>
    </div>
  );
};
