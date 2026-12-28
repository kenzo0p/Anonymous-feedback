import { z } from 'zod'

export const MIN_PARTICIPANTS = 5
export const MIN_RESPONSES = 5 // results stay locked below this
export const MAX_PARTICIPANTS = 200
export const MAX_QUESTIONS = 5

const questionSchema = z.object({
    type: z.enum(['rating', 'text']),
    text: z
        .string()
        .trim()
        .min(3, 'Each question needs at least 3 characters.')
        .max(300, 'Questions must be 300 characters or fewer.'),
})

// A draft may have a short email list; opening checks the minimum.
export const surveyDraftSchema = z.object({
    title: z
        .string()
        .trim()
        .min(3, 'The title needs at least 3 characters.')
        .max(120, 'The title must be 120 characters or fewer.'),
    questions: z
        .array(questionSchema)
        .min(1, 'Add at least one question.')
        .max(MAX_QUESTIONS, `Use at most ${MAX_QUESTIONS} questions.`),
    closesAt: z
        .string()
        .datetime({ offset: true, message: 'Invalid closing time.' })
        .transform((value) => new Date(value))
        .refine((date) => date.getTime() > Date.now(), {
            message: 'The closing time must be in the future.',
        }),
    allowedEmails: z
        .array(
            z
                .string()
                .trim()
                .email('One of the emails is not valid.')
                .toLowerCase()
        )
        .max(MAX_PARTICIPANTS, `Use at most ${MAX_PARTICIPANTS} emails.`)
        .refine((emails) => new Set(emails).size === emails.length, {
            message: 'The email list contains a duplicate.',
        }),
})

export type SurveyDraft = z.output<typeof surveyDraftSchema>
