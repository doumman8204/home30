CREATE TABLE IF NOT EXISTS consultations (
  id TEXT PRIMARY KEY NOT NULL,
  submitted_at TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  region TEXT NOT NULL,
  apartment TEXT NOT NULL,
  planned_date TEXT NOT NULL,
  program TEXT NOT NULL,
  stay_option TEXT,
  question TEXT NOT NULL
);
