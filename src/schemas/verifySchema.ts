import {z} from 'zod'
import { lookupUsername } from './sendMessageSchema'

export const verifySchema = z.object({
    code:z.string().length(6,"Verfification code must be 6 digit")
})

// What the server receives: the form's code plus the username from the URL.
export const verifyRequestSchema = verifySchema.extend({
    username: lookupUsername,
})
