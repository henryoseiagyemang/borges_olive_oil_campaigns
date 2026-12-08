import { z } from "zod";

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number")
    .or(z.literal("")),
  bio: z.string().trim().max(500, "Keep your bio under 500 characters"),
});

export type ProfileInput = z.infer<typeof profileSchema>;
