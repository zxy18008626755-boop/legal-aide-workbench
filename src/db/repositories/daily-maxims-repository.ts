import { randomUUID } from "node:crypto";
import type { DailyMaximDraft, DailyMaximRecord } from "@/shared/types";
import type { SqliteDatabase } from "../connection";

export class DailyMaximsRepository {
  constructor(private readonly db: SqliteDatabase) {}

  getByDate(displayDate: string): DailyMaximRecord | null {
    return (
      (this.db.prepare("SELECT * FROM daily_maxims WHERE display_date = ?").get(displayDate) as
        | DailyMaximRecord
        | undefined) ?? null
    );
  }

  listRecent(limit = 370): DailyMaximRecord[] {
    const safeLimit = Math.min(400, Math.max(1, Math.trunc(limit)));
    return this.db
      .prepare("SELECT * FROM daily_maxims ORDER BY display_date DESC LIMIT ?")
      .all(safeLimit) as DailyMaximRecord[];
  }

  save(draft: DailyMaximDraft): DailyMaximRecord {
    const id = draft.id || randomUUID();
    this.db
      .prepare(
        `INSERT INTO daily_maxims (
          id, display_date, text, attribution, source_url, source_kind,
          verification_status, verified_at, text_fingerprint, delivery_mode
        ) VALUES (
          @id, @display_date, @text, @attribution, @source_url, @source_kind,
          @verification_status, @verified_at, @text_fingerprint, @delivery_mode
        )
        ON CONFLICT(display_date) DO UPDATE SET
          text = excluded.text,
          attribution = excluded.attribution,
          source_url = excluded.source_url,
          source_kind = excluded.source_kind,
          verification_status = excluded.verification_status,
          verified_at = excluded.verified_at,
          text_fingerprint = excluded.text_fingerprint,
          delivery_mode = excluded.delivery_mode`,
      )
      .run({ ...draft, id });
    return this.getByDate(draft.display_date)!;
  }
}
