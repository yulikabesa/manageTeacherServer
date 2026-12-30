CREATE TABLE [languages] (
	[language_id] int IDENTITY(1, 1),
	[language_name] nvarchar(100) NOT NULL,
	CONSTRAINT [languages_pkey] PRIMARY KEY([language_id]),
	CONSTRAINT [languages_language_name_key] UNIQUE([language_name])
);
--> statement-breakpoint
DROP TABLE [teacher_tags];--> statement-breakpoint
ALTER TABLE [tags] DROP CONSTRAINT [tags_is_active_default];--> statement-breakpoint
ALTER TABLE [tags] DROP COLUMN [is_active];