CREATE TABLE "Exam" (
  id UUID PRIMARY KEY,
  "classId" UUID NOT NULL REFERENCES "CourseClass"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  round INTEGER NOT NULL CHECK (round > 0),
  date DATE NOT NULL,
  time TEXT NOT NULL CHECK (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  method TEXT NOT NULL CHECK (method IN ('Vấn đáp','Tiểu luận','Tự luận','Thực hành')),
  room TEXT NOT NULL CHECK (room ~ '^[0-9]{3}-A[1-3]$'),
  UNIQUE ("classId", round),
  UNIQUE ("classId", date, time)
);
