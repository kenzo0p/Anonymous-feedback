import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import dbConnect from "@/lib/dbConnect";
import MessageModel from "@/model/Message.model";
import { User } from "next-auth";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";
import { parseBody } from "@/lib/parseBody";
import { messageNoteSchema } from "@/schemas/messageActionSchemas";

const MAX_NOTE_LENGTH = 500;

export async function POST(request: Request) {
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

  const { data, error: invalid } = await parseBody(request, messageNoteSchema);
  if (invalid) return invalid;
  const { messageId, note } = data;

  await dbConnect();
  try {
    const trimmed = (note ?? "").slice(0, MAX_NOTE_LENGTH).trim();

    // Scope to the owner so a user can only annotate their own messages.
    const result = await MessageModel.updateOne(
      { _id: messageId, recipient: _user._id },
      { note: trimmed }
    );
    if (result.matchedCount === 0) {
      return Response.json(
        { success: false, message: "Message not found" },
        { status: 404 }
      );
    }
    return Response.json(
      { success: true, message: trimmed ? "Note saved" : "Note removed" },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error saving note", error);
    return Response.json(
      { success: false, message: "Error saving note" },
      { status: 500 }
    );
  }
}
