import { z } from "zod";

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
export const STATUSES = ["OPEN", "INVESTIGATING", "CONTAINED", "RESOLVED"];
export const TYPES = [
  "PHISHING",
  "MALWARE",
  "DDOS",
  "BRUTE_FORCE",
  "SUSPICIOUS_ACTIVITY",
  "DATA_EXFILTRATION",
  "INSIDER_THREAT",
  "OTHER",
];

const text = (max) => z.string().trim().max(max).nullable().optional();
const ip = z.union([z.ipv4(), z.ipv6()], { error: "Enter a valid IP address" })
  .nullable()
  .optional();

const fields = {
  title: z.string().trim().min(3, "Title must contain at least 3 characters").max(200),
  description: z.string().trim().min(1, "Description is required").max(10000),
  severity: z.enum(SEVERITIES),
  type: z.enum(TYPES),
  source: text(200),
  affectedAsset: text(200),
  sourceIp: ip,
  destinationIp: ip,
  detectionSource: text(200),
  assigneeId: z.string().max(50).nullable().optional(),
};

export const createIncidentSchema = z.object(fields).strict();

export const updateIncidentSchema = z
  .object({ ...fields, status: z.enum(STATUSES), remediationNotes: text(10000) })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  });

const page = z.coerce.number().int().min(1).default(1);
const limit = z.coerce.number().int().min(1).max(100).default(20);

export const listIncidentsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  type: z.enum(TYPES).optional(),
  assignee: z.enum(["me", "none"]).optional(),
  bookmarked: z.enum(["true"]).optional(),
  page,
  limit,
});

export const commentSchema = z
  .object({
    content: z.string().trim().min(1, "Comment cannot be empty").max(5000),
    kind: z.enum(["COMMENT", "NOTE"]).default("COMMENT"),
  })
  .strict();

export const linkTechniqueSchema = z
  .object({ techniqueId: z.string().trim().max(20) })
  .strict();

export const techniqueQuerySchema = z.object({
  search: z.string().trim().min(2).max(100),
});

export const auditQuerySchema = z.object({ page, limit });
