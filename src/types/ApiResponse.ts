import { Message } from "@/model/Message.model";

export interface ApiResponse {
    success : boolean;
    message:string;
    isAcceptingMessages?:boolean;
    messages?:Array<Message>;
    total?:number;
    unread?:number;
    page?:number;
    hasMore?:boolean;
}
