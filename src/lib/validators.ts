import { z } from "zod";

export const EVENT_CATEGORIES = [
  "Music",
  "Tech",
  "Business",
  "Arts",
  "Sports",
  "Community",
  "General",
] as const;

export const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
  role: z.enum(["ORGANISER", "ATTENDEE"]),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const ticketTypeInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Ticket type name is required").max(50),
  price: z.coerce
    .number()
    .int("Price must be a whole number (KES)")
    .min(1, "Price must be at least KES 1 for M-Pesa payment")
    .max(1_000_000),
  capacity: z.coerce
    .number()
    .int("Capacity must be a whole number")
    .min(1, "Capacity must be at least 1")
    .max(100_000),
});

export const eventInputSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(3000),
  category: z.string().trim().min(2).max(40).default("General"),
  date: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid event date and time"),
  venue: z.string().trim().min(2, "Venue is required").max(150),
  imageUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine(
      (val) => !val || val.startsWith("http://") || val.startsWith("https://") || val.startsWith("/"),
      "Image URL must start with http://, https://, or /"
    ),
  ticketTypes: z
    .array(ticketTypeInputSchema)
    .min(1, "Add at least one ticket type")
    .max(10, "Maximum 10 ticket types per event"),
});

export const bookingCreateSchema = z.object({
  eventId: z.string().min(1, "Event is required"),
  ticketTypeId: z.string().min(1, "Ticket type is required"),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Minimum 1 ticket")
    .max(10, "Maximum 10 tickets per booking"),
  phoneNumber: z.string().trim().min(9, "Enter a valid Kenyan M-Pesa phone number"),
});

export const checkInSchema = z.object({
  code: z.string().trim().min(4, "Ticket code is required").max(64),
  eventId: z.string().optional(),
});
