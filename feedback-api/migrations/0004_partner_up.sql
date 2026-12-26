-- 광고가 실제로 화면에 실린 시각. 글에 적히는 날짜와 '새로 올라온 글' 순서에 쓴다.
-- done은 90일을 세기 시작하는 날이라, 상대와 맞춘 날로 옮겨도 글 순서는 그대로여야 한다
ALTER TABLE partners ADD COLUMN up INTEGER;
UPDATE partners SET up = done WHERE status = 'live';
