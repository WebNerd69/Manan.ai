import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { getMongoDb } from "@/setups/db/mongodb.setup";
import {
    createCalendarClient,
    getGoogleOAuthClient,
} from "@/setups/calendar/googleCalendar.setup";
import { decryptToken, encryptToken } from "@/app/services/calendar/tokenCrypto.service";
import { NotFoundError } from "@/types/lib/errors";

export type ReminderInput = {
    title: string;
    dateISO?: string;
    type: string;
    sourceQuote: string;
    ambiguous: boolean;
};
export function reminderIdempotencyKey(
    conversationId: string,
    title: string,
    dateISO?: string,
): string {
    return createHash("sha256")
        .update(`${conversationId}\n${title}\n${dateISO ?? "ambiguous"}`)
        .digest("hex");
}

async function getUserCalendar(userId: string) {
    const db = await getMongoDb();
    const credential = await db.collection("calendarCredentials").findOne({ userId });
    if (!credential) return null;
    const oauth = getGoogleOAuthClient();
    oauth.setCredentials({
        access_token: decryptToken(String(credential.accessToken)),
        refresh_token:
            typeof credential.refreshToken === "string"
                ? decryptToken(credential.refreshToken)
                : undefined,
        expiry_date:
            typeof credential.expiryDate === "number" ? credential.expiryDate : undefined,
    });
    if (
        typeof credential.expiryDate === "number" &&
        credential.expiryDate < Date.now() + 60_000 &&
        typeof credential.refreshToken === "string"
    ) {
        const { token } = await oauth.getAccessToken();
        if (token)
            await db
                .collection("calendarCredentials")
                .updateOne(
                    { userId },
                    {
                        $set: {
                            accessToken: encryptToken(token),
                            expiryDate: oauth.credentials.expiry_date,
                            updatedAt: new Date(),
                        },
                    },
                );
    }
    return createCalendarClient(oauth);
}

async function insertCalendarReminder(
    calendar: Awaited<ReturnType<typeof getUserCalendar>>,
    input: {
        idempotencyKey: string;
        title: string;
        sourceQuote: string;
        dateISO: string;
        timezone: string;
    },
): Promise<string | undefined> {
    if (!calendar) return undefined;
    const startDate = new Date(input.dateISO);
    const endDate = new Date(startDate.getTime() + 30 * 60_000);
    const requestBody = {
        id: input.idempotencyKey,
        summary: input.title,
        description: input.sourceQuote,
        start: { dateTime: startDate.toISOString(), timeZone: input.timezone },
        end: { dateTime: endDate.toISOString(), timeZone: input.timezone },
        extendedProperties: { private: { idempotencyKey: input.idempotencyKey } },
    };
    try {
        const inserted = await calendar.events.insert({
            calendarId: "primary",
            requestBody,
        });
        return inserted.data.id ?? input.idempotencyKey;
    } catch (error) {
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === 409
        ) {
            const existing = await calendar.events.get({
                calendarId: "primary",
                eventId: input.idempotencyKey,
            });
            return existing.data.id ?? input.idempotencyKey;
        }
        throw error;
    }
}

export async function createReminder(
    userId: string,
    conversationId: string,
    timezone: string,
    input: ReminderInput,
) {
    const db = await getMongoDb();
    const idempotencyKey = reminderIdempotencyKey(
        conversationId,
        input.title,
        input.dateISO,
    );
    const prior = await db.collection("reminders").findOne({ userId, idempotencyKey });
    if (prior) return prior;
    const dateValid =
        input.dateISO !== undefined &&
        !Number.isNaN(Date.parse(input.dateISO)) &&
        !input.ambiguous;
    let status = dateValid ? "pending_auth" : "pending";
    let eventId: string | undefined;
    const calendar = dateValid ? await getUserCalendar(userId) : null;
    if (calendar && dateValid) {
        eventId = await insertCalendarReminder(calendar, {
            idempotencyKey,
            title: input.title,
            sourceQuote: input.sourceQuote,
            dateISO: input.dateISO!,
            timezone,
        });
        status = "created";
    }
    const reminder = {
        userId,
        conversationId,
        timezone,
        ...input,
        idempotencyKey,
        eventId,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
    };
    await db
        .collection("reminders")
        .updateOne(
            { userId, idempotencyKey },
            { $setOnInsert: reminder },
            { upsert: true },
        );
    return reminder;
}

export async function flushPendingReminders(userId: string): Promise<void> {
    const db = await getMongoDb();
    const calendar = await getUserCalendar(userId);
    if (!calendar) return;
    const pending = await db
        .collection("reminders")
        .find({ userId, status: "pending_auth", dateISO: { $type: "string" } })
        .toArray();
    for (const reminder of pending) {
        const dateISO = String(reminder.dateISO);
        if (Number.isNaN(Date.parse(dateISO)) || reminder.ambiguous === true) continue;
        const eventId = await insertCalendarReminder(calendar, {
            idempotencyKey: String(reminder.idempotencyKey),
            title: String(reminder.title),
            sourceQuote: String(reminder.sourceQuote),
            dateISO,
            timezone: String(reminder.timezone ?? "UTC"),
        });
        await db
            .collection("reminders")
            .updateOne(
                { _id: reminder._id, userId },
                { $set: { eventId, status: "created", updatedAt: new Date() } },
            );
    }
}

export async function listReminders(userId: string, conversationId?: string) {
    const db = await getMongoDb();
    return db
        .collection("reminders")
        .find({ userId, ...(conversationId ? { conversationId } : {}) })
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();
}

export async function undoReminder(userId: string, id: string) {
    if (!ObjectId.isValid(id)) throw new NotFoundError("Reminder not found");
    const db = await getMongoDb();
    const reminder = await db
        .collection("reminders")
        .findOne({ _id: new ObjectId(id), userId });
    if (!reminder) throw new NotFoundError("Reminder not found");
    if (reminder.eventId) {
        const calendar = await getUserCalendar(userId);
        if (calendar)
            await calendar.events.delete({
                calendarId: "primary",
                eventId: String(reminder.eventId),
            });
    }
    await db
        .collection("reminders")
        .updateOne(
            { _id: new ObjectId(id), userId },
            { $set: { status: "undone", updatedAt: new Date() } },
        );
    return { ...reminder, status: "undone" };
}
