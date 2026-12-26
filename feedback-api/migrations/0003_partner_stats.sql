-- 광고 횟수: 광고·날짜·종류(seen 카드가 보임, tap 카드를 누름, read 글을 엶, go 글에서 사이트로 감)·화면·기기마다 한 줄에 더해 둔다.
-- 누가 봤는지는 남기지 않는다. 광고를 지우면 같이 지운다
CREATE TABLE IF NOT EXISTS partner_stats (
  id TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  page TEXT NOT NULL,
  device TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (id, day, kind, page, device)
) WITHOUT ROWID;

-- 사진을 둔 이름(ad:<pics>:<이름>). 게시 중인 광고를 고치면 id는 그대로 두고 사진만 새로 보낸 자리로 바꾼다. NULL이면 id와 같다
ALTER TABLE partners ADD COLUMN pics TEXT;
