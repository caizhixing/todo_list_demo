-- 002：为待办增加优先级（priority）与截止日期（due_date）。
--
-- 设计要点：
--   1. priority 默认为 'medium'，保证存量数据无需手动回填；数据库用 CHECK 约束兜底合法值。
--   2. due_date 使用 DATE（日历日期）而非 TIMESTAMPTZ（时刻），避免跨时区造成“日期差一天”。
--   3. 对 due_date 建部分索引（WHERE due_date IS NOT NULL），没有截止日期的行不占索引空间。

ALTER TABLE todos
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'medium',
  ADD COLUMN IF NOT EXISTS due_date DATE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'todos_priority_check'
  ) THEN
    ALTER TABLE todos
      ADD CONSTRAINT todos_priority_check
      CHECK (priority IN ('low', 'medium', 'high'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS todos_priority_idx
  ON todos (priority);

CREATE INDEX IF NOT EXISTS todos_due_date_idx
  ON todos (due_date)
  WHERE due_date IS NOT NULL;
