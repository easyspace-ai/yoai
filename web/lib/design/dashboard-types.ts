export type DashboardPanel = {
  id: string;
  title?: string;
  type: string;
  config?: Record<string, unknown>;
  query?: string;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
};

export type DashboardSpec = {
  id: string;
  title?: string;
  panels: DashboardPanel[];
  refreshInterval?: number;
};
