package projectdata

const socialMediaMigrationFile = "002_social_media_dashboard.sql"
const fanDemographicsMigrationFile = "003_fan_demographics.sql"

// SocialMediaDashboardMigrationSQL creates platform_stats, daily_views, and recent_posts with sample rows.
const SocialMediaDashboardMigrationSQL = `-- Dashboard kit seed: multi-platform social media KPI tables
CREATE TABLE IF NOT EXISTS platform_stats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL UNIQUE,
  followers INTEGER NOT NULL,
  total_posts INTEGER NOT NULL,
  total_likes INTEGER NOT NULL,
  total_comments INTEGER NOT NULL,
  total_shares INTEGER NOT NULL,
  views_30d INTEGER NOT NULL,
  followers_growth_30d INTEGER NOT NULL,
  engagement_rate REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  day_label TEXT NOT NULL,
  views INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS recent_posts (
  post_id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  title TEXT NOT NULL,
  likes INTEGER NOT NULL,
  comments INTEGER NOT NULL,
  shares INTEGER NOT NULL,
  publish_time TEXT NOT NULL
);

INSERT OR IGNORE INTO platform_stats (id, platform, followers, total_posts, total_likes, total_comments, total_shares, views_30d, followers_growth_30d, engagement_rate) VALUES
  (1, '抖音', 852000, 486, 12800000, 520000, 890000, 56000000, 38500, 0.253),
  (2, '小红书', 326000, 218, 5600000, 380000, 260000, 18500000, 18600, 0.337),
  (3, '微信视频号', 189000, 156, 2100000, 95000, 180000, 9200000, 8200, 0.259),
  (4, 'B站', 457000, 312, 8900000, 420000, 350000, 28000000, 22300, 0.345),
  (5, '微博', 283000, 892, 3800000, 180000, 290000, 15000000, 9800, 0.287);

INSERT OR IGNORE INTO daily_views (id, platform, day_label, views) VALUES
  (1, '抖音', '06/20', 1850000),
  (2, '抖音', '06/21', 2100000),
  (3, '抖音', '06/22', 1680000),
  (4, '抖音', '06/23', 2450000),
  (5, '抖音', '06/24', 3200000),
  (6, '抖音', '06/25', 2780000),
  (7, '抖音', '06/26', 1980000),
  (8, '小红书', '06/20', 580000),
  (9, '小红书', '06/21', 620000),
  (10, '小红书', '06/22', 750000),
  (11, '小红书', '06/23', 690000),
  (12, '小红书', '06/24', 880000),
  (13, '小红书', '06/25', 920000),
  (14, '小红书', '06/26', 780000),
  (15, '微信视频号', '06/20', 320000),
  (16, '微信视频号', '06/21', 380000),
  (17, '微信视频号', '06/22', 290000),
  (18, '微信视频号', '06/23', 420000),
  (19, '微信视频号', '06/24', 510000),
  (20, '微信视频号', '06/25', 460000),
  (21, '微信视频号', '06/26', 350000),
  (22, 'B站', '06/20', 920000),
  (23, 'B站', '06/21', 880000),
  (24, 'B站', '06/22', 1050000),
  (25, 'B站', '06/23', 1200000),
  (26, 'B站', '06/24', 980000),
  (27, 'B站', '06/25', 1150000),
  (28, 'B站', '06/26', 1020000),
  (29, '微博', '06/20', 450000),
  (30, '微博', '06/21', 520000),
  (31, '微博', '06/22', 480000),
  (32, '微博', '06/23', 610000),
  (33, '微博', '06/24', 720000),
  (34, '微博', '06/25', 680000),
  (35, '微博', '06/26', 590000);

INSERT OR IGNORE INTO recent_posts (post_id, platform, title, likes, comments, shares, publish_time) VALUES
  ('POST-001', '抖音', '【vlog】周末城市漫步，发现隐藏的宝藏小店', 125000, 8500, 32000, '2026-06-26 08:30'),
  ('POST-002', 'B站', '用Python写一个自动剪辑视频的工具，效率提升10倍', 98000, 6200, 15000, '2026-06-25 20:00'),
  ('POST-003', '小红书', '一周穿搭不重样✨ 早春通勤OOTD合集', 56000, 4200, 18000, '2026-06-25 18:00'),
  ('POST-004', '微信视频号', '职场沟通技巧：如何优雅地拒绝不合理需求', 28000, 1800, 6500, '2026-06-24 12:00'),
  ('POST-005', '微博', '今日份日落分享🌇 生活需要一些仪式感', 35000, 2200, 8900, '2026-06-24 19:30'),
  ('POST-006', '抖音', '挑战连续做30天健身，这是第15天的变化', 89000, 6200, 28000, '2026-06-23 07:00'),
  ('POST-007', 'B站', '【硬核测评】2026年旗舰手机横评：谁是最强影像旗舰？', 156000, 8800, 22000, '2026-06-22 18:30'),
  ('POST-008', '小红书', '私藏烘焙配方🍰 巴斯克芝士蛋糕零失败教程', 42000, 3800, 15000, '2026-06-22 14:00');
`

// FanDemographicsMigrationSQL creates fan_age, fan_gender, and fan_region with sample rows.
const FanDemographicsMigrationSQL = `-- Fan demographics: age, gender, region distribution tables
CREATE TABLE IF NOT EXISTS fan_age (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  age_range TEXT NOT NULL,
  count INTEGER NOT NULL,
  percentage REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS fan_gender (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  gender TEXT NOT NULL,
  count INTEGER NOT NULL,
  percentage REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS fan_region (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  region TEXT NOT NULL,
  count INTEGER NOT NULL,
  percentage REAL NOT NULL
);

INSERT OR IGNORE INTO fan_age (id, platform, age_range, count, percentage) VALUES
  (1, '抖音', '18岁以下', 42600, 5.0),
  (2, '抖音', '18-24岁', 213000, 25.0),
  (3, '抖音', '25-30岁', 247080, 29.0),
  (4, '抖音', '31-40岁', 204480, 24.0),
  (5, '抖音', '41-50岁', 102240, 12.0),
  (6, '抖音', '50岁以上', 42600, 5.0),
  (7, '小红书', '18岁以下', 19560, 6.0),
  (8, '小红书', '18-24岁', 97800, 30.0),
  (9, '小红书', '25-30岁', 107580, 33.0),
  (10, '小红书', '31-40岁', 68460, 21.0),
  (11, '小红书', '41-50岁', 26080, 8.0),
  (12, '小红书', '50岁以上', 6520, 2.0);

INSERT OR IGNORE INTO fan_gender (id, platform, gender, count, percentage) VALUES
  (1, '抖音', '男', 426000, 50.0),
  (2, '抖音', '女', 383400, 45.0),
  (3, '抖音', '其他/未填写', 42600, 5.0),
  (4, '小红书', '男', 114100, 35.0),
  (5, '小红书', '女', 195600, 60.0),
  (6, '小红书', '其他/未填写', 16300, 5.0);

INSERT OR IGNORE INTO fan_region (id, platform, region, count, percentage) VALUES
  (1, '抖音', '广东', 119280, 14.0),
  (2, '抖音', '江苏', 85200, 10.0),
  (3, '抖音', '浙江', 76770, 9.0),
  (4, '小红书', '广东', 48900, 15.0),
  (5, '小红书', '上海', 35860, 11.0),
  (6, '小红书', '北京', 32600, 10.0);
`
