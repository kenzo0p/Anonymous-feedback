import { z } from 'zod'

const messageId = z
    .string({ message: 'Invalid message id.' })
    .regex(/^[a-f\d]{24}$/i, 'Invalid message id.')

export const blockSenderSchema = z.object({ messageId })

export const messageNoteSchema = z.object({
    messageId,
    note: z.string({ message: 'Invalid note.' }).nullish(),
})
