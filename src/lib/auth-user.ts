import { auth, currentUser } from "@clerk/nextjs/server";
import connectDB, { User } from "@/lib/db";

export async function requireUser() {
  const { userId } = await auth();
  if (!userId) throw new Error("Unauthorized");
  await connectDB();
  const profile = await currentUser();
  await User.updateOne({ clerkId: userId }, { $set: { clerkId: userId, email: profile?.emailAddresses[0]?.emailAddress, name: [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") } }, { upsert: true });
  return userId;
}
