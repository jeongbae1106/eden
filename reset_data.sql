
DELETE FROM bracket_games;
DELETE FROM bracket_players;
DELETE FROM brackets;
DELETE FROM match_players;
DELETE FROM matches;
DELETE FROM sessions;

DELETE FROM members WHERE is_joker = 0 AND name <> '윤정배';

DELETE FROM sqlite_sequence WHERE name IN ('matches', 'brackets', 'bracket_games');
