import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import dbConnect from "@/lib/dbConnect";
import MessageModel from "@/model/Message.model";
import { User } from "next-auth";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";

export async function POST() {
  const session = await getServerSession(authOptions);
  const _user: User = session?.user;
  if (!session || !_user?._id) {
    return Response.json(
      { success: false, message: "Not authenticated" },
      { status: 401 }
    );
  }

  const { success, reset } = await ratelimit.account.limit(_user._id);
  if (!success) return tooManyRequests(reset);

  await dbConnect();
  try {
    const result = await MessageModel.updateMany(
      { recipient: _user._id, read: false },
      { read: true }
    );
    return Response.json(
      { success: true, message: "Marked as read", updated: result.modifiedCount },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error marking messages read", error);
    return Response.json(
      { success: false, message: "Error marking messages read" },
      { status: 500 }
    );
  }
}
