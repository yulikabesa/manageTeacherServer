// src/services/tagService.ts
import { db } from "../db/db";
import { tags } from "../db/schemas/tags";

export const TAG_CATEGORIES = ["GENERAL", "SUBJECT", "LANGUAGE", "OTHER"] as const;
export type TagCategory = (typeof TAG_CATEGORIES)[number];

export class TagService {
  static async getTags() {
    return db
      .select({
        tag_id: tags.tag_id,
        tag_name: tags.tag_name,
        tag_category: tags.tag_category,
      })
      .from(tags)
      .orderBy(tags.tag_category, tags.tag_name);
  }

  static async createTag(tagName: string, tagCategory: TagCategory) {
    const [tag] = await db
      .insert(tags)
      .output()
      .values({ tag_name: tagName, tag_category: tagCategory });
    return tag;
  }
}
