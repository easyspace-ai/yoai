-- Dashboard kit seed: ecommerce KPI tables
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
