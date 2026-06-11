"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type ActivityPoint = {
  date: string;
  scans: number;
  vulns: number;
};

type SeverityPoint = {
  name: string;
  value: number;
  fill: string;
};

type TrendPoint = {
  label: string;
  vulns: number;
  tests: number;
  endpoints: number;
  date: string;
};

const tooltipStyle = {
  borderRadius: "8px",
  border: "1px solid var(--border)",
  background: "var(--card)",
  fontSize: "12px",
};

export function ScanActivityChart({ data }: { data: ActivityPoint[] }) {
  const hasActivity = data.some((d) => d.scans > 0);

  if (!hasActivity) {
    return <ChartEmpty message="No scan activity in the last 14 days" />;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <defs>
          <linearGradient id="scanGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#103fd3" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#103fd3" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="vulnGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ef4444" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#ef4444" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Area
          type="monotone"
          dataKey="scans"
          name="Scans"
          stroke="#103fd3"
          fill="url(#scanGradient)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="vulns"
          name="Vulnerabilities"
          stroke="#ef4444"
          fill="url(#vulnGradient)"
          strokeWidth={2}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function SeverityPieChart({ data }: { data: SeverityPoint[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="No severity data yet" />;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="50%"
          innerRadius={58}
          outerRadius={88}
          paddingAngle={3}
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.fill} stroke="transparent" />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function VulnTrendChart({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="Run more scans to see trends" />;
  }

  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line
          type="monotone"
          dataKey="vulns"
          name="Vulnerabilities"
          stroke="#ef4444"
          strokeWidth={2.5}
          dot={{ r: 4, fill: "#ef4444" }}
          activeDot={{ r: 6 }}
        />
        <Line
          type="monotone"
          dataKey="tests"
          name="Test cases"
          stroke="#38c793"
          strokeWidth={2}
          dot={{ r: 3, fill: "#38c793" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function TestVolumeChart({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="No test volume data" />;
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="tests" name="Test cases" fill="#103fd3" radius={[6, 6, 0, 0]} />
        <Bar dataKey="endpoints" name="Endpoints" fill="#38bdf8" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed bg-muted/20 px-4 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}
