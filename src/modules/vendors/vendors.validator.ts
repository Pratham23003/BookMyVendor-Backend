import { z } from 'zod';

const httpUrlSchema = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine(
    (val) => val.startsWith('http://') || val.startsWith('https://'),
    'URL must start with http:// or https://'
  );

const socialLinksSchema = z
  .object({
    instagram: httpUrlSchema.optional(),
    facebook: httpUrlSchema.optional(),
    youtube: httpUrlSchema.optional(),
    linkedin: httpUrlSchema.optional(),
    x: httpUrlSchema.optional(),
  })
  .strict();

const gstinSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim().toUpperCase();
    return trimmed.length > 0 ? trimmed : undefined;
  },
  z
    .string()
    .regex(
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
      'Invalid 15-character GSTIN format (e.g. 27ABCDE1234F1Z5)'
    )
    .optional()
);

export const onboardVendorSchema = z
  .object({
    businessName: z.string().trim().min(2).max(120),
    description: z.string().trim().min(20).max(2000),
    contactEmail: z.string().trim().email().max(255),
    phoneNumber: z
      .string()
      .trim()
      .min(7)
      .max(20)
      .regex(/^[+0-9\s()-]+$/, 'Invalid phone number format'),
    addressLine: z.string().trim().min(5).max(200),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    postalCode: z.string().trim().min(3).max(20),
    country: z.string().trim().min(2).max(80).default('India'),
    gstin: gstinSchema,
    websiteUrl: httpUrlSchema.optional(),
    socialLinks: socialLinksSchema.optional(),
  })
  .strict();

export const updateVendorProfileSchema = z
  .object({
    businessName: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(20).max(2000).optional(),
    contactEmail: z.string().trim().email().max(255).optional(),
    phoneNumber: z
      .string()
      .trim()
      .min(7)
      .max(20)
      .regex(/^[+0-9\s()-]+$/, 'Invalid phone number format')
      .optional(),
    addressLine: z.string().trim().min(5).max(200).optional(),
    city: z.string().trim().min(2).max(80).optional(),
    state: z.string().trim().min(2).max(80).optional(),
    postalCode: z.string().trim().min(3).max(20).optional(),
    country: z.string().trim().min(2).max(80).optional(),
    gstin: gstinSchema,
    websiteUrl: httpUrlSchema.nullable().optional(),
    socialLinks: socialLinksSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export type OnboardVendorInput = z.infer<typeof onboardVendorSchema>;
export type UpdateVendorProfileInput = z.infer<typeof updateVendorProfileSchema>;
