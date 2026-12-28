CREATE TABLE [group_commanders] (
	[group_id] bigint,
	[commander_user_id] bigint,
	[access_level] varchar(20) NOT NULL CONSTRAINT [group_commanders_access_level_default] DEFAULT ('MANAGER'),
	[granted_by_user_id] bigint,
	[granted_at_utc] datetime2(0) NOT NULL CONSTRAINT [group_commanders_granted_at_utc_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [group_commanders_pkey] PRIMARY KEY([group_id],[commander_user_id]),
	CONSTRAINT [group_commanders_access_level_check] CHECK ([group_commanders].[access_level] IN ('MANAGER', 'DELEGATE'))
);
--> statement-breakpoint
CREATE TABLE [group_teachers] (
	[group_teacher_id] bigint IDENTITY(1, 1),
	[group_id] bigint NOT NULL,
	[teacher_user_id] bigint NOT NULL,
	[approved_request_id] bigint,
	[joined_at_utc] datetime2(0) NOT NULL CONSTRAINT [group_teachers_joined_at_utc_default] DEFAULT (SYSUTCDATETIME()),
	[left_at_utc] datetime2(0),
	CONSTRAINT [group_teachers_pkey] PRIMARY KEY([group_teacher_id]),
	CONSTRAINT [group_teachers_left_after_joined_check] CHECK ([group_teachers].[left_at_utc] IS NULL OR [group_teachers].[left_at_utc] >= [group_teachers].[joined_at_utc])
);
--> statement-breakpoint
CREATE TABLE [role_requests] (
	[request_id] bigint IDENTITY(1, 1),
	[requester_user_id] bigint NOT NULL,
	[requested_role] varchar(20) NOT NULL,
	[requested_group_id] bigint,
	[status] varchar(20) NOT NULL CONSTRAINT [role_requests_status_default] DEFAULT ('PENDING'),
	[reviewed_by_user_id] bigint,
	[review_note] nvarchar(500),
	[requested_at_utc] datetime2(0) NOT NULL CONSTRAINT [role_requests_requested_at_utc_default] DEFAULT (SYSUTCDATETIME()),
	[reviewed_at_utc] datetime2(0),
	CONSTRAINT [role_requests_pkey] PRIMARY KEY([request_id]),
	CONSTRAINT [role_requests_requested_role_check] CHECK ([role_requests].[requested_role] IN ('TEACHER', 'COMMANDER')),
	CONSTRAINT [role_requests_group_check] CHECK (
        ([role_requests].[requested_role] = 'TEACHER' AND [role_requests].[requested_group_id] IS NOT NULL)
        OR
        ([role_requests].[requested_role] = 'COMMANDER' AND [role_requests].[requested_group_id] IS NULL)
      ),
	CONSTRAINT [role_requests_status_check] CHECK ([role_requests].[status] IN ('PENDING', 'APPROVED', 'REJECTED')),
	CONSTRAINT [role_requests_review_check] CHECK (
        (
          [role_requests].[status] = 'PENDING'
          AND [role_requests].[reviewed_by_user_id] IS NULL
          AND [role_requests].[reviewed_at_utc] IS NULL
        )
        OR
        (
          [role_requests].[status] IN ('APPROVED', 'REJECTED')
          AND [role_requests].[reviewed_by_user_id] IS NOT NULL
          AND [role_requests].[reviewed_at_utc] IS NOT NULL
        )
      )
);
--> statement-breakpoint
CREATE TABLE [tags] (
	[tag_id] bigint IDENTITY(1, 1),
	[tag_name] nvarchar(50) NOT NULL,
	[created_by] bigint NOT NULL,
	[is_active] bit NOT NULL CONSTRAINT [tags_is_active_default] DEFAULT ((1)),
	CONSTRAINT [tags_pkey] PRIMARY KEY([tag_id]),
	CONSTRAINT [tags_tag_name_key] UNIQUE([tag_name])
);
--> statement-breakpoint
CREATE TABLE [teacher_groups] (
	[group_id] bigint IDENTITY(1, 1),
	[group_name] nvarchar(150) NOT NULL,
	[description] nvarchar(500),
	[is_active] bit NOT NULL CONSTRAINT [teacher_groups_is_active_default] DEFAULT ((1)),
	[created_by_user_id] bigint,
	[created_at_utc] datetime2(0) NOT NULL CONSTRAINT [teacher_groups_created_at_utc_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [teacher_groups_pkey] PRIMARY KEY([group_id]),
	CONSTRAINT [teacher_groups_group_name_key] UNIQUE([group_name])
);
--> statement-breakpoint
DROP TABLE [teacher_applications];--> statement-breakpoint
ALTER TABLE [group_commanders] ADD CONSTRAINT [group_commanders_group_id_teacher_groups_group_id_fk] FOREIGN KEY ([group_id]) REFERENCES [teacher_groups]([group_id]);--> statement-breakpoint
ALTER TABLE [group_commanders] ADD CONSTRAINT [group_commanders_commander_user_id_Users_user_id_fk] FOREIGN KEY ([commander_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [group_commanders] ADD CONSTRAINT [group_commanders_granted_by_user_id_Users_user_id_fk] FOREIGN KEY ([granted_by_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [group_teachers] ADD CONSTRAINT [group_teachers_group_id_teacher_groups_group_id_fk] FOREIGN KEY ([group_id]) REFERENCES [teacher_groups]([group_id]);--> statement-breakpoint
ALTER TABLE [group_teachers] ADD CONSTRAINT [group_teachers_teacher_user_id_Users_user_id_fk] FOREIGN KEY ([teacher_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [group_teachers] ADD CONSTRAINT [group_teachers_approved_request_id_role_requests_request_id_fk] FOREIGN KEY ([approved_request_id]) REFERENCES [role_requests]([request_id]);--> statement-breakpoint
ALTER TABLE [role_requests] ADD CONSTRAINT [role_requests_requester_user_id_Users_user_id_fk] FOREIGN KEY ([requester_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [role_requests] ADD CONSTRAINT [role_requests_requested_group_id_teacher_groups_group_id_fk] FOREIGN KEY ([requested_group_id]) REFERENCES [teacher_groups]([group_id]);--> statement-breakpoint
ALTER TABLE [role_requests] ADD CONSTRAINT [role_requests_reviewed_by_user_id_Users_user_id_fk] FOREIGN KEY ([reviewed_by_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [tags] ADD CONSTRAINT [tags_created_by_Users_user_id_fk] FOREIGN KEY ([created_by]) REFERENCES [Users]([user_id]);--> statement-breakpoint
ALTER TABLE [teacher_groups] ADD CONSTRAINT [teacher_groups_created_by_user_id_Users_user_id_fk] FOREIGN KEY ([created_by_user_id]) REFERENCES [Users]([user_id]);--> statement-breakpoint
CREATE UNIQUE INDEX [group_teachers_one_active_per_teacher] ON [group_teachers] ([teacher_user_id]) WHERE [left_at_utc] IS NULL;