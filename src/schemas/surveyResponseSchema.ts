import { z } from 'zod'
import { fromBase64Url, SIGNATURE_BYTES, TOKEN_BYTES } from '@/lib/blindToken'
import type { SurveyQuestion } from '@/model/Survey.model'

export const MAX_ANSWER_LENGTH = 1000

const bytes = (length: number) =>
    z
        .string()
        .max(length * 2)
        .regex(/^[\w-]+$/, 'Invalid request')
        .refine(
            (text) => {
                try {
                    return fromBase64Url(text).length === length
                } catch {
                    return false
                }
            },
            { message: 'Invalid request' }
        )

export const signRequestSchema = z
    .object({ blinded: bytes(SIGNATURE_BYTES) })
    .strict()

// .strict() refuses extra fields, so nothing that identifies a person can be
// sent along with the answers by mistake.
export const submitResponseSchema = z
    .object({
        token: bytes(TOKEN_BYTES),
        signature: bytes(SIGNATURE_BYTES),
        answers: z.record(z.union([z.number(), z.string()])),
    })
    .strict()

const rating = z
    .number({ message: 'Please choose a rating for every rating question.' })
    .int()
    .min(1)
    .max(5)

const text = z
    .string({ message: 'Invalid answer' })
    .trim()
    .max(MAX_ANSWER_LENGTH, `Use at most ${MAX_ANSWER_LENGTH} characters per answer.`)
    .default('')

/** Ratings are required, text is optional, unknown questions are refused. */
export function answersSchema(questions: SurveyQuestion[]) {
    return z
        .object(
            Object.fromEntries(
                questions.map((q) => [q.id, q.type === 'rating' ? rating : text])
            )
        )
        .strict()
        .refine((answers) => Object.values(answers).some((a) => a !== ''), {
            message: 'Please answer at least one question.',
        })
}
