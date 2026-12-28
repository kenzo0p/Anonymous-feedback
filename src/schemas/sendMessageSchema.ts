import { z } from 'zod'
import { messageSchema } from './messageSchema'

// `username` only looks up an existing account, so it is looser than the
// sign-up rules: older accounts may not follow them.
export const lookupUsername = z
    .string({ message: 'Invalid username.' })
    .trim()
    .min(1, 'Username is required.')
    .max(100, 'Invalid username.')

export const sendMessageSchema = messageSchema.extend({
    username: lookupUsername,
})
