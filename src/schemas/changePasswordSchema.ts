import { z } from 'zod'

// What the server receives (the form checks the confirmation itself).
export const changePasswordRequestSchema = z.object({
    currentPassword: z.string().min(1, { message: 'Current password is required.' }),
    newPassword: z.string().min(6, { message: 'Password must be at least 6 chars.' }),
})

export const changePasswordSchema = changePasswordRequestSchema
    .extend({ confirmPassword: z.string() })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Passwords don't match.",
        path: ['confirmPassword'],
    })
