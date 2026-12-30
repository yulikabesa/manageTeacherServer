// src/services/languageService.ts
import { db } from "../db/db";
import { languages } from "../db/schemas/languages";

export class LanguageService {
  static async getLanguages() {
    return db
      .select({
        language_id: languages.language_id,
        language_name: languages.language_name,
      })
      .from(languages)
      .orderBy(languages.language_name);
  }
}
