import { z } from 'zod'

export const MAX_THEMES = 8
export const MAX_THEME_TITLE = 100
export const MAX_THEME_ACTION = 300

/** What the AI must return. It names answers by number and never counts them. */
export const aiThemesSchema = z
    .object({
        themes: z
            .array(
                z
                    .object({
                        title: z.string().trim().min(1).max(MAX_THEME_TITLE),
                        action: z.string().trim().min(1).max(MAX_THEME_ACTION),
                        answers: z.array(z.number().int()),
                    })
                    .strict()
            )
            .max(MAX_THEMES),
    })
    .strict()

export type AiThemes = z.output<typeof aiThemesSchema>
