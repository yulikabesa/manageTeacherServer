CREATE TABLE [teacher_profiles] (
	[teacher_id] bigint,
	[profession] nvarchar(150),
	[education] nvarchar(500),
	[seniority_start_date] datetime2(0),
	[approved_by] bigint,
	[approved_at_utc] datetime2(0),
	CONSTRAINT [teacher_profiles_pkey] PRIMARY KEY([teacher_id]),
	CONSTRAINT [teacher_profiles_approval_consistency] CHECK (([teacher_profiles].[approved_by] IS NULL AND [teacher_profiles].[approved_at_utc] IS NULL)
        OR ([teacher_profiles].[approved_by] IS NOT NULL AND [teacher_profiles].[approved_at_utc] IS NOT NULL)),
	CONSTRAINT [teacher_profiles_seniority_start_date_not_future] CHECK ([teacher_profiles].[seniority_start_date] IS NULL OR [teacher_profiles].[seniority_start_date] <= SYSUTCDATETIME())
);
--> statement-breakpoint
ALTER TABLE [teacher_applications] DROP CONSTRAINT [teacher_applications_user_id_key];--> statement-breakpoint
ALTER TABLE [teacher_profiles] ADD CONSTRAINT [teacher_profiles_teacher_id_Users_user_id_fk] FOREIGN KEY ([teacher_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [teacher_profiles] ADD CONSTRAINT [teacher_profiles_approved_by_Users_user_id_fk] FOREIGN KEY ([approved_by]) REFERENCES [Users]([user_id]);