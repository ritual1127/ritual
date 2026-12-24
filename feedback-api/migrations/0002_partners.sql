-- 광고 신청(사진은 FEEDBACK_KV의 ad:<id>:<이름>). 고칠 점을 알려 준 신청과 내린 광고는 90일 뒤에 지운다
CREATE TABLE IF NOT EXISTS partners (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,                 -- 사람 심사를 기다리기 시작한 시각(하루 안에 끝내기로 한 기준)
  url TEXT NOT NULL,
  host TEXT NOT NULL,
  how TEXT NOT NULL,                   -- 사이트 주인을 확인한 방법: meta·file·dns
  owner TEXT NOT NULL,                 -- 신청한 브라우저 열쇠의 해시
  email TEXT NOT NULL,
  consent TEXT NOT NULL,               -- 동의한 문구의 날짜
  post TEXT NOT NULL,                  -- 글(JSON, partner/article.js의 cleanPost)
  ai TEXT,                             -- AI 심사 결과(JSON), 답하지 못했으면 NULL
  status TEXT NOT NULL,                -- wait·fix·live·off
  note TEXT NOT NULL DEFAULT '',       -- 운영자가 적은 고칠 점·내린 이유
  done INTEGER,                        -- 운영자가 정한 시각(AI만 본 신청은 NULL)
  mailed INTEGER                       -- 결과 메일을 보낸 시각
);
CREATE INDEX IF NOT EXISTS partners_status ON partners(status);
CREATE INDEX IF NOT EXISTS partners_owner ON partners(owner);
