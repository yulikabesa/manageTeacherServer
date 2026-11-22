ALTER TABLE [Users] ADD [reset_code_hash] varchar(64);--> statement-breakpoint
ALTER TABLE [Users] ADD [reset_code_expires] datetime2(0);