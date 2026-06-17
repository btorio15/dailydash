CREATE TABLE `google_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`access_token` text,
	`token_expiry_ts` integer
);
