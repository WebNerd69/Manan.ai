import { describe, expect, it } from "vitest";
import { reminderIdempotencyKey } from "@/app/services/reminders/reminders.service";

describe("reminder idempotency", () => {
    it("creates a stable key for the same conversation, title, and date", () => {
        expect(reminderIdempotencyKey("conversation", "Send slides", "2026-12-04")).toBe(
            reminderIdempotencyKey("conversation", "Send slides", "2026-12-04"),
        );
    });

    it("separates distinct reminders", () => {
        expect(
            reminderIdempotencyKey("conversation", "Send slides", "2026-12-04"),
        ).not.toBe(reminderIdempotencyKey("conversation", "Review slides", "2026-12-04"));
    });
});
