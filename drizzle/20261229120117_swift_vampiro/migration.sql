CREATE TABLE [teacher_tags] (
	[teacher_user_id] bigint,
	[tag_id] bigint,
	CONSTRAINT [teacher_tags_pkey] PRIMARY KEY([teacher_user_id],[tag_id])
);
--> statement-breakpoint
ALTER TABLE [tags] DROP CONSTRAINT [tags_created_by_Users_user_id_fk];
--> statement-breakpoint
ALTER TABLE [tags] ADD [tag_category] nvarchar(30) NOT NULL CONSTRAINT [tags_tag_category_default] DEFAULT ('GENERAL');--> statement-breakpoint
ALTER TABLE [teacher_tags] ADD CONSTRAINT [teacher_tags_teacher_user_id_teacher_profiles_teacher_id_fk] FOREIGN KEY ([teacher_user_id]) REFERENCES [teacher_profiles]([teacher_id]);--> statement-breakpoint
ALTER TABLE [teacher_tags] ADD CONSTRAINT [teacher_tags_tag_id_tags_tag_id_fk] FOREIGN KEY ([tag_id]) REFERENCES [tags]([tag_id]);--> statement-breakpoint
ALTER TABLE [tags] DROP COLUMN [created_by];--> statement-breakpoint
ALTER TABLE [tags] ADD CONSTRAINT [tag_category_check] CHECK ([tags].[tag_category] IN ('GENERAL', 'SUBJECT', 'LANGUAGE', 'OTHER'));