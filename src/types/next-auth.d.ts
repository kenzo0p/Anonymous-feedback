import 'next-auth';

// How this session proved its email. Missing on sessions from before the check.
type VerifiedVia = 'email' | 'google' | 'github';

declare module 'next-auth' {
  interface Session {
    user: {
      _id?: string;
      isVerified?: boolean;
      isAcceptingMessages?: boolean;
      username?: string;
      verifiedVia?: VerifiedVia;
    } & DefaultSession["user"];
  }
  interface User {
    _id?:string;
    isVerified?:boolean;
    isAcceptingMessages?:boolean;
    username?:string;
  }
}

declare module 'next-auth/jwt'{
  interface JWT {
    id?: string;
    isVerified?: boolean;
    isAcceptingMessages?: boolean;
    username?: string;
    verifiedVia?: VerifiedVia;
  }
}
