PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'0001_init.sql','2026-10-14 09:24:24');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(2,'0002_member_grade.sql','2026-10-15 03:52:41');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(3,'0003_match_court.sql','2026-10-15 04:06:03');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(4,'0004_match_temperature.sql','2026-10-15 04:18:12');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(5,'0005_match_comment.sql','2026-10-15 04:55:50');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(6,'0006_member_roles.sql','2026-10-16 01:48:54');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(7,'0007_brackets.sql','2026-10-16 02:36:20');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(8,'0008_bracket_per_player.sql','2026-10-16 02:46:08');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(9,'0009_bracket_codes.sql','2026-10-16 07:50:02');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(10,'0010_member_last_seen.sql','2026-10-16 08:05:07');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(11,'0011_joker.sql','2026-10-20 06:03:47');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(12,'0012_joker2.sql','2026-10-20 06:39:17');
CREATE TABLE members (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  phone      TEXT    NOT NULL,
  pw_hash    TEXT    NOT NULL,
  pw_salt    TEXT    NOT NULL,
  joined_at  TEXT    NOT NULL              
, grade TEXT NOT NULL DEFAULT '정회원'
  CHECK (grade IN ('정회원', '게스트', '관리자', '개발자')), last_seen_at TEXT, is_joker INTEGER NOT NULL DEFAULT 0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(5,'테니스1','010-0000-0000','3efc0a93bdf70f7bec95892f426b17f6da427c3a7013331a95fbe7aeed451cec','714ad9bc17c02233ed2576878c4a23c5','2026-10-15 09:28:01','정회원','2026-10-20 14:38:38',0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(6,'테니스2','010-0000-0000','ea42ef777ca9e245fec5db418d095cc8a04a81e6678dca66c3bdd45b980d794d','6e680a73a733a73c49472b5d06466555','2026-10-15 09:28:25','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(7,'테니스3','010-0000-0000','5409e35e3179806640e3551907a942427648963ddcb7f02ac35df30f5de18003','6ea8b839d8b3d93d8c2d82ad7284c746','2026-10-15 09:28:43','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(8,'테니스4','010-0000-0000','981e2d528f6c2ad653d24e914df1a90b735ffc1724c1bd3290248c034146d4b8','1e5750087188d1211c29c443371f2ce0','2026-10-15 09:29:03','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(9,'배영광','010-5279-3889','77761a85c424cc8e4aef4493338290bf8ed5c186ba0f3698f548d48808c2006f','3e95beab519bdd4e70a7e85d682dde58','2026-10-15 09:40:36','관리자','2026-10-20 16:47:12',0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(10,'윤정배','010-2550-4421','61cc8f1c525ba3aa9b2e6220612102012310d6fdcbb159e9bef0e1e71e5791fd','decb75ddd65f55b826af65e06e24edd9','2026-10-15 09:44:56','개발자','2026-10-23 13:56:07',0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(11,'김용갑','010-8713-2378','dbd4ab6adf47893fd60f75d22ae484d3efa43ddd58ac9abad7a7525e07fd10b6','f4b2f72c0167c19b67ec38acf3bc853e','2026-10-15 10:20:47','관리자','2026-10-16 19:39:38',0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(12,'게스트1','','ac44321f5509182b870d7ed832bf27dfcce645e41a2032643c953963ea423e87','81951a02eed3544286e590a8fe598575','2026-10-15 12:53:44','게스트',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(13,'이동관','010-4843-3628','d9e01244e2fc05472a996223fbe795264e0387759a714c284032bcb0bbad51b3','478c81627d179ecbf90dd2a33a10e204','2026-10-15 16:10:40','관리자',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(14,'이제환','010-8876-8929','f9af4177af3c760679bea979dd96ef8c4555e96ba60db73a3fc8559a33713487','c2261cad0c1ef4eed3cb11f58e8a7a58','2026-10-15 16:45:41','관리자',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(15,'테니스5','010-0000-0000','779065ff62f8e2a044641105c8da762893e144483ac57e5a65b7111fa2556c25','d5e3bd37a91b640198e902aabe39f023','2026-10-16 17:08:44','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(16,'테니스6','010-0000-0000','4609852f44b8089dabf6e36976814c2b68a9aba4325fe5e43ebca31d8a38e690','54a8605e32f8b6a76403873860ee802f','2026-10-16 17:09:10','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(17,'테니스7','010-0000-0000','9fd2a815651e38f1e14cfbb96a0b610b10b636bfa43720c8761c70ebcde54d07','d90da8a548ddc12f69130b7faa4fe7c7','2026-10-16 17:09:29','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(18,'테니스8','010-0000-0000','911c23c06782743155f22a522e0d24179a0f80d52f1c018110cefd58c6d660ba','30e4f1f6ec182998529e4e7e7d28d846','2026-10-16 17:09:49','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(19,'테니스9','010-0000-0000','32044d4c04d883d459c5e2bd20fe55d486c65f43b5de511b86494c17d06e024c','c50507c47bd765e94a7ebee83441be0e','2026-10-16 17:10:15','정회원',NULL,0);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(20,'조커','','!','!','2026-10-20 15:03:47','게스트',NULL,1);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(21,'조커2','','!','!','2026-10-20 15:39:17','게스트',NULL,1);
INSERT INTO "members" ("id","name","phone","pw_hash","pw_salt","joined_at","grade","last_seen_at","is_joker") VALUES(22,'테니스99','010-0000-0000','edda20dc62b5db1cedecaba522e68057ba7de70cf50ca9b23db2feeb85dc70c6','517d1115eb1f9c715fe3ee1144b44b26','2026-10-23 16:35:46','정회원',NULL,0);
CREATE TABLE sessions (
  token      TEXT    PRIMARY KEY,
  member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
);
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('3945b8c5529291a867bb3292f0ce8bfcfa84ba8c074449645264aecf1f0016fd',9,'2026-10-15 09:40:39','2027-01-13 09:40:39');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('f7a50188b2d4371a8725dd7477154feeb89b2d7a8586d92023f3b411b803bd68',11,'2026-10-15 10:20:49','2027-01-13 10:20:49');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9de17e6c8ed8614fb18908db357d3ec3762ee0d968298b5c0aca048afb2a2504',10,'2026-10-15 10:46:46','2027-01-13 10:46:46');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('640f35c66eb60151a04108af21e3ef1387dfa5c566ece70857a95a4c2d31d398',10,'2026-10-15 10:52:17','2027-01-13 10:52:17');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9373531d0014ebd270ddd954c9044a349ae6747bf960d4dccfa7071ed598b304',10,'2026-10-15 13:17:40','2027-01-13 13:17:40');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('6d781354c93254af17f8389893866ef8732cc4bc865c4f3a7810b42c3e4cc922',10,'2026-10-15 13:19:00','2027-01-13 13:19:00');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('4e3437e739f95f7373f9ffcb34e33b60313ffc5a332808a6f3c52b1242703ef5',10,'2026-10-15 13:24:47','2027-01-13 13:24:47');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2979456b76d9c5f292d4a874ff68f3ca024d834818411127ec0151bafa4984e8',10,'2026-10-15 13:39:40','2027-01-13 13:39:40');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2edb21e866621406e4f9e8d739390a54b14bbe72aec7e3254870a5979e2eb970',10,'2026-10-15 13:40:18','2027-01-13 13:40:18');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('7d20ed45f5a4349be73cbe1fbfda577b0119e055de35e7bbbaf053ea1e1197ab',10,'2026-10-15 13:40:32','2027-01-13 13:40:32');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('fbfa320233b718d4faf2d71773060f36729393b516504626adba90030f629911',10,'2026-10-15 13:44:30','2027-01-13 13:44:30');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('c85ea17b177e8185a812840dbd12ed2e09da5d3b916a35e1a1b5751e69d89a8f',10,'2026-10-15 13:56:13','2027-01-13 13:56:13');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('d1f59fa2ad1eaadcd88efab094119d529fa867c9bb10b7f8f22b6e08f9c470f7',10,'2026-10-15 13:59:22','2027-01-13 13:59:22');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('7932d821c91f27c3269b24bc89e0813b5324dc4740a3fd3469434e4caa8ed450',10,'2026-10-15 14:02:53','2027-01-13 14:02:53');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('c1efd03c71eaadd083fd214b82217aea43f08561472db2fc06a1db061dcb38d7',10,'2026-10-15 14:05:25','2027-01-13 14:05:25');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9e4fcba5ee0dab01869bbbced93e1885965e828f43212d5646c53718de889223',10,'2026-10-15 14:09:42','2027-01-13 14:09:42');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('6b908ab5d3fc233683dc38a0003063b3810a65b7093869097bfd022249b32abd',10,'2026-10-15 14:21:45','2027-01-13 14:21:45');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('b8232738bad5233931369e826847410237699496ac5bdd932ad29f6fcb295c66',10,'2026-10-15 14:22:34','2027-01-13 14:22:34');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('5b25be60f56524ec68a7de83709072994f05ef5602f5985fda35bf740c6a6360',10,'2026-10-15 14:22:42','2027-01-13 14:22:42');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('712a371263ace9e8c63a1fe0eef19fa43d6e25943dc60bef746cdc2928ecf401',11,'2026-10-15 14:32:44','2027-01-13 14:32:44');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('09be5bf2bd24b1013e0ac2255e541842b6dc8eb8a93b7e9eb54768c354855aa3',10,'2026-10-15 14:42:48','2027-01-13 14:42:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('3b3f36c95842d86a3caef260a1141998b970b029955931f60c2acd5dbcae75ec',10,'2026-10-15 14:51:22','2027-01-13 14:51:22');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('a7a7d3f1a296e081b6a24cf946ee9ce0774cf969f1b78857fc2734560f4b75d7',10,'2026-10-15 14:53:48','2027-01-13 14:53:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2da39eb2e8d8a1761d406a610bb2cab964e5e06512d51f2298e0ba2beb822571',10,'2026-10-15 14:56:43','2027-01-13 14:56:43');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('00240f21257b93bc66c61290fd11ae49a9703ee90c69be9aea85686914fa82cc',11,'2026-10-15 15:38:48','2027-01-13 15:38:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('b042e6eb4cf3b9a3bbf05fe6a5ab31f5482fa9fe2286873b217a20fb54a3a439',13,'2026-10-15 16:10:43','2027-01-13 16:10:43');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2a797730bdbbef4d36d7b44a1c02b720c288dc1f9f1b99738da92ded27782d49',10,'2026-10-15 16:13:32','2027-01-13 16:13:32');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('ea23a0831b37aedea84bad6bf7b2e099f65352e34b23b6c300c8d325e6707cbc',10,'2026-10-15 16:19:28','2027-01-13 16:19:28');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('23e30dc05b04abed68e3ce72de93e1f79c27f618bbc81350181993b243708c7b',10,'2026-10-15 16:19:47','2027-01-13 16:19:47');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('b9db0cc6a39a6d54f09b631bce7753803f117eb6608c95972cf83fec807c40e5',13,'2026-10-15 16:22:50','2027-01-13 16:22:50');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('06ac722619030455a9f1aba90f2f390f978132b43ecc9807d3374109fe768628',10,'2026-10-15 16:23:20','2027-01-13 16:23:20');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('0bc78a3c7a79aebbe222eae5c3c24f7d456c31dd542ae4fac3e90ca59b2038f0',10,'2026-10-15 16:24:14','2027-01-13 16:24:14');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('feab8612c7bf767fcd06fc5572666a6cfccd41dbf2f3e572ae480c95c8cacead',10,'2026-10-15 16:27:07','2027-01-13 16:27:07');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('1900add294abdccfa5e1a93e139fa39914db72368b7a00abc6650a78383a8567',10,'2026-10-15 16:29:04','2027-01-13 16:29:04');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('d239ac10397f6088ed287fc33154d29bc00bd15262c4f16b5e3222dabec922b8',10,'2026-10-15 16:34:12','2027-01-13 16:34:12');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('c0844cfc314ef2f30aa3e7a0635cf3dd3cf6034b9988352d7057db2014e3a3ca',14,'2026-10-15 16:45:47','2027-01-13 16:45:47');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('83cb8c0dae35beb74151c4193bf337dae1a08e9ddf7e7ead535bd2caad91661e',11,'2026-10-15 16:47:29','2027-01-13 16:47:29');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('ca54b6f2f6ad236e99c178319ee54c83b8178398b2143d4494cf02cb224cf507',10,'2026-10-15 16:56:07','2027-01-13 16:56:07');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('ed98f0d9106c5d708009eaa865d83eb8e524f687af2ca027bfb8ddc2ffe5400b',10,'2026-10-15 19:45:48','2027-01-13 19:45:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('05532290f7bd5b47941b9578d733c0c8c0bc703bc80473d52ff678d8f4acaa3c',10,'2026-10-16 09:30:15','2027-01-14 09:30:15');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('a5cdeb1be2c039656ef0f50bdf4f14a41693d88e012e96021d1dcb33e84da23e',10,'2026-10-16 09:30:29','2027-01-14 09:30:29');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('0d42a1da206ea6fa59dd0ca5454f8a0ccc821d8182ac1d196c2d9dd31e41ca1e',10,'2026-10-16 09:54:30','2027-01-14 09:54:30');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('67ef3f6db850035d26f113b43281cff2d2fd6d9ea006f671ae75bd777e9247d3',10,'2026-10-16 10:03:44','2027-01-14 10:03:44');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('4b2921cd578d5f932376bb28fbcc493a884cf69982c43b446527134044a0d72f',10,'2026-10-16 10:49:23','2027-01-14 10:49:23');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('637dee60723589935b26c21db6a065766bc2512883fd1e8ffa33dc8cfe034fbd',10,'2026-10-16 11:38:39','2027-01-14 11:38:39');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('433cd4871d366c432444fcc91156ea3c35eb76369c4fa839cc479619baa1752b',10,'2026-10-16 11:46:27','2027-01-14 11:46:27');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('c9451482e2dd106b88e6e11a4847386f475a560a2db1c1d49651bb6b0850314e',10,'2026-10-16 12:01:23','2027-01-14 12:01:23');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('b4c5a07f90c6aa16e32e763e620a62096241260cbe7daa6763c293c907f148b0',10,'2026-10-16 12:01:34','2027-01-14 12:01:34');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('0cd68300c98c702ef28fd1f223511e05b8955ae213c4f949c3c236a32cf2d99d',10,'2026-10-16 12:04:31','2027-01-14 12:04:31');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('86c5c8bd84f55ecd1b6ca3087afeffc805c7db92b0fbd5d551807bdbeceba49c',10,'2026-10-16 12:05:23','2027-01-14 12:05:23');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('677ad147d49004062d3f0b9e67879834cbac383a3584cc48107889d9162fc0b2',10,'2026-10-16 12:09:31','2027-01-14 12:09:31');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('ef0cbb4eee473ff2d0200edc8771005c5d0a03c3e157a3082b8620d09717584f',10,'2026-10-16 12:09:48','2027-01-14 12:09:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('0c56d5cbc166bf18742a7492a2c469b163108178c849f0a0efe22501fabf2e2e',10,'2026-10-16 12:21:51','2027-01-14 12:21:51');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('8222122731881e994d31b5c30c89b38d0774d76705d82fd25bf553d5d1d5cef5',10,'2026-10-16 12:26:53','2027-01-14 12:26:53');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('1986ae4554c5e45089b0e7c28b75e36730d004618663209f2f2b5e545ed10f1e',10,'2026-10-16 12:32:20','2027-01-14 12:32:20');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('7cce2708dc00f2ae26429695bf9778e069c6061fb1006fcd80f5e5bad5640232',10,'2026-10-16 12:39:16','2027-01-14 12:39:16');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('3e0c045028c7bea1e9f531658a567f2c48092d90549e42efe69320b72754e916',10,'2026-10-16 16:50:30','2027-01-14 16:50:30');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('fe10538d7440300d6c06cd48cee0da41d50255eb522658f121f4c917ec970f09',10,'2026-10-16 16:50:48','2027-01-14 16:50:48');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9ad8ab70e6cec2cee8780f09ac062b43c6fa76bde348659e44670131e8b803c5',10,'2026-10-16 17:10:28','2027-01-14 17:10:28');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('519d88b09596714d582e79c2d974d35cb3598438b73866a816f87d6eb9fc8670',10,'2026-10-16 17:13:42','2027-01-14 17:13:42');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2e97a83fbb0a2d84455531bd77921bb6a75d152b30a0442a7bfd247558cafbca',10,'2026-10-16 17:16:44','2027-01-14 17:16:44');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('df2d508ee61c96b0538d70c3bf532090bd03bb1c5c0a280ac9c5655888a5a95c',10,'2026-10-16 17:47:51','2027-01-14 17:47:51');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('f466223becd7474a713af4bf1c45644b7a848d550a04133086087cadb747f1fa',10,'2026-10-16 17:54:47','2027-01-14 17:54:47');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('531c363e248aabaafcfb055642fb97b3511f44acad45aca7723bb7df4ace91da',11,'2026-10-16 19:39:38','2027-01-14 19:39:38');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2faf9408739f75bfe1ba7929c4b3514734ba42c4f6c2ef1a2a5fd2d64893416c',10,'2026-10-19 16:29:56','2027-01-17 16:29:56');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('ab758171191b091ffba65403ce50370386177211999d111cf24752cf6919a0da',10,'2026-10-19 18:01:59','2027-01-17 18:01:59');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('a90c258a70e0637d18e9bbff1f91d610dfbaf1b31e9e5d1b02de2e72468a4d99',10,'2026-10-19 18:06:58','2027-01-17 18:06:58');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('3a3d6c169916d2cb8d56194a9658a418a8990413b0a8d2fffe0ad23e695ccbbf',10,'2026-10-19 18:15:27','2027-01-17 18:15:27');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('f8c1dfbd891385057eadb6a7b43a47aa27741b89e567371feaac43b1c5a8f8bd',10,'2026-10-19 18:28:16','2027-01-17 18:28:16');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('d1b049fb38ee92f8adde36fc0fd3dddf2650f8cd79cb5be8ef097cf3f2d45637',10,'2026-10-19 18:54:05','2027-01-17 18:54:05');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('d30e553f07070cdd57ff7421704b91dba358ce4cd43475b639ce282c424ff332',10,'2026-10-20 14:39:15','2027-01-18 14:39:15');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('e926387f7b775bf67040d2468f287bedf6c8f3e4ddfa8441cd43189cca62cf3b',10,'2026-10-20 14:46:35','2027-01-18 14:46:35');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('829e7f8a65cdb1e8998055ea86ede2f3cc4d251285d4e2260558ffe0d6ebc8ba',10,'2026-10-20 15:39:43','2027-01-18 15:39:43');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9625cec05e2f519985b61853589201092ed14ad5004a4376afdd1fd80ee19e84',10,'2026-10-20 15:45:08','2027-01-18 15:45:08');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('bf72a6d3deb3568f19c3c1c34c285d0d3e4a8adfa4c0b8b07b87adb388207525',10,'2026-10-20 15:48:41','2027-01-18 15:48:41');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('9edf84de0be87c5225c6026aa8904a781cfc9730b7ae8111b7230ead02747f11',10,'2026-10-20 15:59:30','2027-01-18 15:59:30');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('8a5eb1572ec59ee75a0b7acd7b862325d6da8f2fd0d54394c5fa7e8b3027ac28',10,'2026-10-20 16:11:15','2027-01-18 16:11:15');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('f041f90a51122e6d1b50112df481b34ecd187b58d25c1ce08e1ad45ce5b49c45',9,'2026-10-20 16:47:12','2027-01-18 16:47:12');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('77409813baf42a512a4d43bc2e0568e2f670fa416d1f0b1f9ccb942deb575ffb',9,'2026-10-20 16:48:14','2027-01-18 16:48:14');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('1b0418deb13584ebb8324005e3829c85eeda9c62ca0f743c986c69813640d391',10,'2026-10-21 11:14:19','2027-01-19 11:14:19');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('bc43428bd09c40c16cdab9f551105cdfc1817ad376d18c24e784dac6c679020c',10,'2026-10-21 14:51:01','2027-01-19 14:51:01');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('c310928f7a2f1e57c071919e899691487bd245cf5654b523c50e41772463b082',10,'2026-10-21 14:58:08','2027-01-19 14:58:08');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('2ee2ff28178fd1ff4ad8d5f786f9335fd76cb8c02e020c24d0b54f1e8d561c10',10,'2026-10-23 13:56:06','2027-01-21 13:56:06');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('d5a0cd894d609aac085bf00f2a8d7dde13d86da647179bb1ea31431db342fe7a',10,'2026-10-23 16:35:58','2027-01-21 16:35:58');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('b07cb485c5d69d0dc7c076c99efbc6c196cb4486f3ac68515a78c021a8285227',10,'2026-10-23 16:36:59','2027-01-21 16:36:59');
INSERT INTO "sessions" ("token","member_id","created_at","expires_at") VALUES('cf7c58d1f97d15d6130a361595e0ffe589ca8f4ade8c1f47440e161aa18ef7c9',10,'2026-10-23 17:25:42','2027-01-21 17:25:42');
CREATE TABLE matches (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT    NOT NULL CHECK (type IN ('singles', 'doubles')),
  score_a     INTEGER NOT NULL CHECK (score_a BETWEEN 0 AND 6),
  score_b     INTEGER NOT NULL CHECK (score_b BETWEEN 0 AND 6),
  winner      TEXT    NOT NULL CHECK (winner IN ('A', 'B', 'D')),  
  recorded_by INTEGER REFERENCES members(id),
  recorded_at TEXT    NOT NULL              
, court TEXT NOT NULL DEFAULT '하드' CHECK (court IN ('하드', '잔디', '클레이')), temperature REAL, comment TEXT CHECK (comment IS NULL OR length(comment) <= 100));
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(2,'doubles',6,2,'A',10,'2026-10-15 09:45:19','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(3,'doubles',6,0,'A',10,'2026-10-15 09:45:36','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(4,'doubles',4,4,'D',10,'2026-10-15 10:14:28','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(5,'doubles',2,1,'A',10,'2026-10-15 10:14:50','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(6,'doubles',5,5,'D',10,'2026-10-15 10:22:28','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(7,'doubles',6,2,'A',10,'2026-10-15 10:22:44','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(8,'doubles',4,6,'B',11,'2026-10-15 10:27:51','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(9,'doubles',1,6,'B',10,'2026-10-15 12:56:26','하드',NULL,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(12,'doubles',6,4,'A',10,'2026-10-16 11:55:42','잔디',19.3,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(14,'doubles',6,2,'A',10,'2026-10-16 12:10:51','하드',19.7,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(15,'doubles',4,6,'B',10,'2026-10-16 12:15:07','잔디',19.7,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(16,'doubles',0,6,'B',10,'2026-10-16 17:07:02','잔디',21.4,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(17,'doubles',3,6,'B',10,'2026-10-16 20:09:10','잔디',17.8,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(18,'doubles',6,4,'A',10,'2026-10-19 18:56:39','잔디',14.7,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(19,'doubles',5,5,'D',10,'2026-10-20 15:51:17','잔디',20.8,NULL);
INSERT INTO "matches" ("id","type","score_a","score_b","winner","recorded_by","recorded_at","court","temperature","comment") VALUES(20,'doubles',6,5,'A',10,'2026-10-20 15:51:41','잔디',20.8,NULL);
CREATE TABLE match_players (
  match_id    INTEGER NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members(id),
  team        TEXT    NOT NULL CHECK (team IN ('A', 'B')),
  result      TEXT    NOT NULL CHECK (result IN ('W', 'L', 'D')),  
  recorded_at TEXT    NOT NULL,             
  PRIMARY KEY (match_id, member_id)
);
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(2,10,'A','W','2026-10-15 09:45:19');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(2,5,'A','W','2026-10-15 09:45:19');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(2,6,'B','L','2026-10-15 09:45:19');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(2,7,'B','L','2026-10-15 09:45:19');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(3,10,'A','W','2026-10-15 09:45:36');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(3,9,'A','W','2026-10-15 09:45:36');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(3,5,'B','L','2026-10-15 09:45:36');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(3,8,'B','L','2026-10-15 09:45:36');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(4,10,'A','D','2026-10-15 10:14:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(4,6,'A','D','2026-10-15 10:14:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(4,5,'B','D','2026-10-15 10:14:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(4,7,'B','D','2026-10-15 10:14:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(5,10,'A','W','2026-10-15 10:14:50');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(5,5,'A','W','2026-10-15 10:14:50');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(5,6,'B','L','2026-10-15 10:14:50');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(5,7,'B','L','2026-10-15 10:14:50');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(6,10,'A','D','2026-10-15 10:22:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(6,11,'A','D','2026-10-15 10:22:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(6,5,'B','D','2026-10-15 10:22:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(6,6,'B','D','2026-10-15 10:22:28');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(7,10,'A','W','2026-10-15 10:22:44');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(7,11,'A','W','2026-10-15 10:22:44');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(7,5,'B','L','2026-10-15 10:22:44');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(7,6,'B','L','2026-10-15 10:22:44');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(8,11,'A','L','2026-10-15 10:27:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(8,5,'A','L','2026-10-15 10:27:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(8,10,'B','W','2026-10-15 10:27:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(8,6,'B','W','2026-10-15 10:27:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(9,10,'A','L','2026-10-15 12:56:26');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(9,12,'A','L','2026-10-15 12:56:26');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(9,11,'B','W','2026-10-15 12:56:26');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(9,9,'B','W','2026-10-15 12:56:26');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(12,5,'A','W','2026-10-16 11:55:42');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(12,12,'A','W','2026-10-16 11:55:42');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(12,6,'B','L','2026-10-16 11:55:42');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(12,8,'B','L','2026-10-16 11:55:42');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(14,11,'A','W','2026-10-16 12:10:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(14,10,'A','W','2026-10-16 12:10:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(14,9,'B','L','2026-10-16 12:10:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(14,14,'B','L','2026-10-16 12:10:51');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(15,8,'A','L','2026-10-16 12:15:07');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(15,12,'A','L','2026-10-16 12:15:07');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(15,7,'B','W','2026-10-16 12:15:07');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(15,6,'B','W','2026-10-16 12:15:07');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(16,11,'A','L','2026-10-16 17:07:02');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(16,14,'A','L','2026-10-16 17:07:02');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(16,10,'B','W','2026-10-16 17:07:02');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(16,13,'B','W','2026-10-16 17:07:02');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(17,11,'A','L','2026-10-16 20:09:10');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(17,7,'A','L','2026-10-16 20:09:10');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(17,13,'B','W','2026-10-16 20:09:10');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(17,9,'B','W','2026-10-16 20:09:10');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(18,11,'A','W','2026-10-19 18:56:39');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(18,7,'A','W','2026-10-19 18:56:39');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(18,13,'B','L','2026-10-19 18:56:39');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(18,16,'B','L','2026-10-19 18:56:39');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(19,13,'A','D','2026-10-20 15:51:17');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(19,11,'A','D','2026-10-20 15:51:17');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(19,10,'B','D','2026-10-20 15:51:17');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(19,14,'B','D','2026-10-20 15:51:17');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(20,5,'A','W','2026-10-20 15:51:41');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(20,15,'A','W','2026-10-20 15:51:41');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(20,6,'B','L','2026-10-20 15:51:41');
INSERT INTO "match_players" ("match_id","member_id","team","result","recorded_at") VALUES(20,7,'B','L','2026-10-20 15:51:41');
CREATE TABLE brackets (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  type        TEXT    NOT NULL CHECK (type IN ('singles', 'doubles')),
  mode        TEXT    NOT NULL CHECK (mode IN ('individual', 'team')),
  group_count INTEGER NOT NULL CHECK (group_count BETWEEN 1 AND 4),
  created_by  INTEGER REFERENCES members(id),
  created_at  TEXT    NOT NULL              -- YYYY-MM-DD hh:mm:ss (한국 시간)
, per_player INTEGER);
INSERT INTO "brackets" ("id","type","mode","group_count","created_by","created_at","per_player") VALUES(1,'doubles','individual',2,10,'2026-10-16 11:39:40',NULL);
INSERT INTO "brackets" ("id","type","mode","group_count","created_by","created_at","per_player") VALUES(2,'doubles','individual',2,10,'2026-10-16 17:06:28',4);
INSERT INTO "brackets" ("id","type","mode","group_count","created_by","created_at","per_player") VALUES(3,'doubles','team',1,10,'2026-10-19 18:54:37',4);
INSERT INTO "brackets" ("id","type","mode","group_count","created_by","created_at","per_player") VALUES(4,'doubles','individual',2,10,'2026-10-20 15:46:00',3);
INSERT INTO "brackets" ("id","type","mode","group_count","created_by","created_at","per_player") VALUES(5,'doubles','individual',2,10,'2026-10-20 15:49:55',4);
CREATE TABLE bracket_players (
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  group_no   INTEGER NOT NULL CHECK (group_no BETWEEN 0 AND 3),   -- 0=A, 1=B, 2=C, 3=D
  member_id  INTEGER NOT NULL REFERENCES members(id),
  team_no    INTEGER, code TEXT, gender TEXT CHECK (gender IS NULL OR gender IN ('M', 'F')), seed INTEGER NOT NULL DEFAULT 0,                                             -- 팀전: 같은 번호끼리 한 팀
  PRIMARY KEY (bracket_id, member_id)
);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,0,11,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,0,9,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,0,10,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,0,13,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,0,14,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,1,5,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,1,6,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,1,7,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,1,8,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(1,1,12,NULL,NULL,NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,11,NULL,'1',NULL,1);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,9,NULL,'6',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,10,NULL,'3',NULL,1);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,13,NULL,'4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,14,NULL,'2',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,0,7,NULL,'5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,5,NULL,'C','F',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,8,NULL,'2','M',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,15,NULL,'1','M',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,16,NULL,'D','F',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,17,NULL,'A','F',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(2,1,18,NULL,'B','F',0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,11,1,'R1',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,9,1,'R2',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,6,1,'R3',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,7,1,'R4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,5,1,'R5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,18,1,'R6',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,13,2,'B1',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,10,2,'B2',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,17,2,'B3',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,16,2,'B4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,15,2,'B5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(3,0,8,2,'B6',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(4,1,5,NULL,'2',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(4,1,6,NULL,'1',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(4,1,7,NULL,'5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(4,1,8,NULL,'3',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(4,1,15,NULL,'4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,0,11,NULL,'3',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,0,9,NULL,'4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,0,10,NULL,'2',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,0,13,NULL,'1',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,0,14,NULL,'5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,1,5,NULL,'1',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,1,6,NULL,'3',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,1,7,NULL,'4',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,1,8,NULL,'5',NULL,0);
INSERT INTO "bracket_players" ("bracket_id","group_no","member_id","team_no","code","gender","seed") VALUES(5,1,15,NULL,'2',NULL,0);
CREATE TABLE bracket_games (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  bracket_id INTEGER NOT NULL REFERENCES brackets(id) ON DELETE CASCADE,
  group_no   INTEGER NOT NULL CHECK (group_no BETWEEN 0 AND 3),
  seq        INTEGER NOT NULL,                                    -- 그룹 안 경기 순서 (1부터)
  a1 INTEGER NOT NULL REFERENCES members(id), a2 INTEGER REFERENCES members(id),
  b1 INTEGER NOT NULL REFERENCES members(id), b2 INTEGER REFERENCES members(id),
  match_id   INTEGER REFERENCES matches(id) ON DELETE SET NULL    -- 결과 입력 전에는 NULL
);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(1,1,0,1,11,10,9,14,14);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(2,1,0,2,13,11,10,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(3,1,0,3,13,9,14,10,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(4,1,0,4,14,11,13,10,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(5,1,0,5,14,13,11,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(6,1,1,1,5,12,6,8,12);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(7,1,1,2,7,8,5,6,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(8,1,1,3,12,6,7,5,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(9,1,1,4,8,12,7,6,15);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(10,1,1,5,12,7,8,5,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(11,2,0,1,11,14,10,13,16);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(12,2,0,2,11,7,13,9,17);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(13,2,0,3,14,10,7,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(14,2,0,4,11,13,14,7,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(15,2,0,5,14,13,10,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(16,2,0,6,11,9,10,7,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(17,2,1,1,15,17,8,18,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(18,2,1,2,15,5,8,16,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(19,2,1,3,17,18,5,16,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(20,2,1,4,15,18,8,5,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(21,2,1,5,15,16,8,17,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(22,2,1,6,17,5,18,16,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(23,3,0,1,11,7,13,16,18);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(24,3,0,2,11,18,10,15,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(25,3,0,3,11,5,13,15,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(26,3,0,4,11,9,13,10,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(27,3,0,5,9,18,17,15,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(28,3,0,6,9,5,17,16,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(29,3,0,7,9,6,10,17,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(30,3,0,8,6,18,16,15,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(31,3,0,9,6,5,10,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(32,3,0,10,6,7,13,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(33,3,0,11,7,18,16,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(34,3,0,12,7,5,17,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(35,4,1,1,6,15,5,7,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(36,4,1,2,6,5,8,15,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(37,4,1,3,8,20,15,7,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(38,4,1,4,6,7,5,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(39,5,0,1,13,10,11,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(40,5,0,2,13,11,10,14,19);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(41,5,0,3,13,9,11,14,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(42,5,0,4,13,14,10,9,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(43,5,0,5,10,11,9,14,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(44,5,1,1,5,15,6,7,20);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(45,5,1,2,5,6,15,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(46,5,1,3,5,7,6,8,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(47,5,1,4,5,8,15,7,NULL);
INSERT INTO "bracket_games" ("id","bracket_id","group_no","seq","a1","a2","b1","b2","match_id") VALUES(48,5,1,5,15,6,7,8,NULL);
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',12);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('members',22);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('matches',20);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('brackets',5);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('bracket_games',48);
CREATE INDEX idx_sessions_member ON sessions(member_id);
CREATE INDEX idx_matches_recorded_at ON matches(recorded_at);
CREATE INDEX idx_mp_member_time ON match_players(member_id, recorded_at);
CREATE INDEX idx_members_grade ON members(grade);
CREATE INDEX idx_bracket_games ON bracket_games(bracket_id, group_no, seq);
