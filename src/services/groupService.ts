// src/services/groupService.ts
import { db } from "../db/db";
import { and, eq } from "drizzle-orm";
import { teacherGroups } from "../db/schemas/teacherGroups";
import { groupCommanders } from "../db/schemas/groupCommanders";

export class GroupService {
  // Groups users can ask to join - for the dropdown in registration
  static async getActiveGroups() {
    return db
      .select({
        group_id: teacherGroups.group_id,
        group_name: teacherGroups.group_name,
        description: teacherGroups.description,
      })
      .from(teacherGroups)
      .where(eq(teacherGroups.is_active, true))
      .orderBy(teacherGroups.group_name);
  }

  // Returns the group only if it exists and is open for requests
  static async findActiveGroup(groupId: number) {
    const [group] = await db
      .select({ group_id: teacherGroups.group_id })
      .top(1)
      .from(teacherGroups)
      .where(
        and(
          eq(teacherGroups.group_id, groupId),
          eq(teacherGroups.is_active, true),
        ),
      );
    return group;
  }

  static async getGroupById(groupId: number) {
    const [group] = await db
      .select({ group_id: teacherGroups.group_id })
      .top(1)
      .from(teacherGroups)
      .where(eq(teacherGroups.group_id, groupId));
    return group;
  }

  static async createGroup(
    groupName: string,
    description: string | null,
    createdBy: number,
  ) {
    const [group] = await db
      .insert(teacherGroups)
      .output()
      .values({
        group_name: groupName,
        description,
        created_by_user_id: createdBy,
      });
    return group;
  }

  // Makes the commander responsible for the group
  static async assignCommander(
    groupId: number,
    commanderId: number,
    accessLevel: "MANAGER" | "DELEGATE",
    grantedBy: number,
  ) {
    const [row] = await db
      .insert(groupCommanders)
      .output()
      .values({
        group_id: groupId,
        commander_user_id: commanderId,
        access_level: accessLevel,
        granted_by_user_id: grantedBy,
      });
    return row;
  }

  static async isGroupCommander(groupId: number, commanderId: number) {
    const [row] = await db
      .select({ group_id: groupCommanders.group_id })
      .top(1)
      .from(groupCommanders)
      .where(
        and(
          eq(groupCommanders.group_id, groupId),
          eq(groupCommanders.commander_user_id, commanderId),
        ),
      );
    return !!row;
  }
}
