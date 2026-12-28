import { sendVerificationEmail } from "@/helpers/sendVerificationEmail";
import dbConnect from "@/lib/dbConnect";
import UserModel from "@/model/User.model";
import bcrypt from "bcryptjs";
import { ratelimit, getClientIp, tooManyRequests } from "@/lib/ratelimit";
import { parseBody } from "@/lib/parseBody";
import { findUserByEmail } from "@/lib/userEmail";
import { generateCode } from "@/lib/generateCode";
import { signUpSchema } from "@/schemas/signUpSchema";

export async function POST(request: Request) {
  const { success, reset } = await ratelimit.signup.limit(getClientIp(request));
  if (!success) return tooManyRequests(reset);

  const { data, error: invalid } = await parseBody(request, signUpSchema);
  if (invalid) return invalid;
  const { username, email, password } = data;

  await dbConnect();
  try {
    const existingUserVerifiedByUsername = await UserModel.findOne({
      username,
      isVerified: true,
    });
    if (existingUserVerifiedByUsername) {
      return Response.json(
        {
          success: false,
          message: "User already exist with this username",
        },
        { status: 400 }
      );
    }
    const existingUserByEmail = await findUserByEmail(email);
    const verifyCode = generateCode();
    if (existingUserByEmail) {
      if (existingUserByEmail.isVerified) {
        return Response.json(
          { success: false, message: "User already exist with this email." },
          { status: 400 }
        );
      } else {
        const hashedPassword = await bcrypt.hash(password, 10);
        existingUserByEmail.username = username;
        existingUserByEmail.password = hashedPassword;
        existingUserByEmail.verifyCode = verifyCode;
        existingUserByEmail.verifyCodeExpiry = new Date(Date.now() + 3600000);
        existingUserByEmail.verifyAttempts = 0;
        await existingUserByEmail.save();
      }
    } else {
      const hashedPassword = await bcrypt.hash(password, 10);
      const expiryDate = new Date();
      expiryDate.setHours(expiryDate.getHours() + 1);

      const newUser = new UserModel({
        username,
        email,
        verifyCode,
        verifyCodeExpiry: expiryDate,
        password: hashedPassword,
        isVerified: false,
        isAcceptingMessages: true,
      });
      await newUser.save();
    }
    // send verification email
    const emailResponse = await sendVerificationEmail(
      email,
      username,
      verifyCode
    );

    if (!emailResponse.success) {
      return Response.json(
        { success: false, message: emailResponse.message },
        { status: 500 }
      );
    }
    return Response.json(
      {
        success: true,
        message: "User resgistered successfully . Please verify your email.",
      },
      { status: 201 }
    );
  } catch {
    console.error("Error while registering user");
    return Response.json(
      {
        success: false,
        message: "Error while registering the user",
      },
      { status: 500 }
    );
  }
}
