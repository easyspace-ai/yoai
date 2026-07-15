package projectdata

const DashboardTemplateID = "dashboard"

// DashboardSeedMigrationSQL creates ecommerce dashboard tables and sample rows.
const DashboardSeedMigrationSQL = `-- Dashboard kit seed: ecommerce KPI tables
CREATE TABLE IF NOT EXISTS sales_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  amount REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_label TEXT NOT NULL,
  revenue REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,
  product TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL
);

INSERT OR IGNORE INTO sales_metrics (id, amount) VALUES
  (1, 128900.0),
  (2, 96200.0),
  (3, 84500.0),
  (4, 71200.0);

INSERT OR IGNORE INTO daily_stats (id, day_label, revenue) VALUES
  (1, '周一', 52000),
  (2, '周二', 48000),
  (3, '周三', 61000),
  (4, '周四', 55000),
  (5, '周五', 72000),
  (6, '周六', 89000),
  (7, '周日', 78000);

INSERT OR IGNORE INTO orders (order_id, product, amount, status) VALUES
  ('ORD-1001', '无线耳机', 299.0, '已发货'),
  ('ORD-1002', '运动跑鞋', 459.0, '待发货'),
  ('ORD-1003', '智能手表', 1299.0, '已发货'),
  ('ORD-1004', '保温杯', 89.0, '已完成'),
  ('ORD-1005', '蓝牙音箱', 199.0, '待发货');
`

const dashboardSeedMigrationFile = "001_ecommerce_dashboard.sql"

// DashboardMainJSON is the default table-backed dashboard spec for new projects.
const DashboardMainJSON = `{
  "title": "电商数据看板",
  "refresh": "30s",
  "panels": [
    {
      "id": "kpi-gmv",
      "title": "GMV 成交总额",
      "query": "SELECT SUM(amount) AS gmv FROM sales_metrics",
      "binding": { "kind": "catalog", "catalog": "app", "query": "SELECT SUM(amount) AS gmv FROM sales_metrics" },
      "refresh": { "interval": "30s", "onMount": true },
      "viz": { "type": "stat", "y": "gmv" },
      "grid": { "x": 0, "y": 0, "w": 3, "h": 2 }
    },
    {
      "id": "kpi-orders",
      "title": "今日订单",
      "query": "SELECT COUNT(*) AS orders FROM orders",
      "binding": { "kind": "catalog", "catalog": "app", "query": "SELECT COUNT(*) AS orders FROM orders" },
      "refresh": { "interval": "30s", "onMount": true },
      "viz": { "type": "stat", "y": "orders" },
      "grid": { "x": 3, "y": 0, "w": 3, "h": 2 }
    },
    {
      "id": "bar-daily",
      "title": "近7日销售额",
      "query": "SELECT day_label, revenue FROM daily_stats ORDER BY id",
      "binding": { "kind": "catalog", "catalog": "app", "query": "SELECT day_label, revenue FROM daily_stats ORDER BY id" },
      "refresh": { "interval": "1m", "onMount": true },
      "viz": { "type": "bar", "x": "day_label", "y": "revenue" },
      "grid": { "x": 0, "y": 2, "w": 6, "h": 4 }
    },
    {
      "id": "table-orders",
      "title": "最新订单",
      "query": "SELECT order_id, product, amount, status FROM orders ORDER BY order_id",
      "binding": { "kind": "catalog", "catalog": "app", "query": "SELECT order_id, product, amount, status FROM orders ORDER BY order_id" },
      "refresh": { "interval": "30s", "onMount": true },
      "viz": { "type": "table" },
      "grid": { "x": 6, "y": 2, "w": 6, "h": 4 }
    }
  ]
}`
