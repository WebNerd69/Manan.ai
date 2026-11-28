import { getMongoDb } from "@/setups/db/mongodb.setup";

export type UserSettings = {
    userId: string;
    outputLanguage: string;
    timezone: string;
    spokenLanguages: string[];
    keyterms: string[];
    createdAt?: Date;
    updatedAt?: Date;
};

export const DEFAULT_USER_SETTINGS = {
    outputLanguage: "English",
    timezone: "Asia/Kolkata",
    spokenLanguages: [] as string[],
    keyterms: [] as string[],
};

export async function getUserSettings(userId: string) {
    const db = await getMongoDb();
    const stored = await db.collection<UserSettings>("userSettings").findOne({ userId });
    return { ...DEFAULT_USER_SETTINGS, ...stored, userId, timezoneConfigured: Boolean(stored?.timezone) };
}

export async function updateUserSettings(userId: string, update: Partial<Omit<UserSettings, "userId" | "createdAt" | "updatedAt">>) {
    const db = await getMongoDb();
    const now = new Date();
    await db.collection<UserSettings>("userSettings").updateOne(
        { userId },
        { $set: { ...update, updatedAt: now }, $setOnInsert: { userId, createdAt: now } },
        { upsert: true },
    );
    return getUserSettings(userId);
}
