import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import UserModel from "@/model/User.model";
import dbConnect from "@/lib/dbConnect";
import { User } from "next-auth";
import { parseBody } from "@/lib/parseBody";
import { AcceptMessageSchema } from "@/schemas/acceptMessageSchema";

export async function POST(request: Request) {
  await dbConnect();
  const session = await getServerSession(authOptions);
  const user: User = session?.user;
  if(!session || !session.user){
    return Response.json({success:false , message:"Not authenticated"},{status : 401})
  }
  const userId = user._id
  const { data, error: invalid } = await parseBody(request, AcceptMessageSchema)
  if (invalid) return invalid
  try {
    const updatedUser = await UserModel.findByIdAndUpdate(userId , {isAcceptingMessages:data.acceptMessages},{returnDocument:"after"}).select("isAcceptingMessages")
    if(!updatedUser) {
        return Response.json({success:false , message:"failed to update user status to accept messages" },{status:401})
    }else {
        return Response.json({success:true , message:"Message acceptance status updated successfully" ,isAcceptingMessages:updatedUser.isAcceptingMessages},{status:200})
    }
  } catch (error) {
    console.error("failed to update user status to accept messages" ,error)
    return Response.json({success:false , message:"failed to update user status to accept messages"},{status:500})
  }
}

export async function GET() {
    await dbConnect()

    const session = await getServerSession(authOptions)
    const user : User = session?.user
    if(!session || !session.user) {
        return Response.json({success:false , message:"Not Authenticated"}, {status:401})
    }
    const userId = user._id
   try {
     const foundUser = await UserModel.findById(userId)
     if(!foundUser) {
         return Response.json({success:false , message:"failed to found the user" },{status:404})
     }
     return Response.json({success:true , message:"User found successfully",isAcceptingMessages:foundUser.isAcceptingMessages},{status:200})
   } catch (error) {
        console.error("Error in getting message acceptance status",error)
        return Response.json({success:false , message:"Error in getting message acceptance status"},{status:500})
   }
}
