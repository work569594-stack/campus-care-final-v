import { z } from 'zod';

export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PHOTOS = 3;

export const createIssueSchema = z.object({
  room_id: z.string().min(2, 'Please select a valid room or location'),
  category: z.enum([
    'Lights',
    'Fans',
    'Projectors',
    'Wi-Fi',
    'AC',
    'Plumbing/Washroom',
    'Furniture',
    'Electrical',
    'Cleanliness',
    'Equipment',
    'Other',
  ]),
  urgency: z.enum(['low', 'medium', 'urgent']),
  title: z
    .string()
    .trim()
    .min(5, 'Summary must be at least 5 characters')
    .max(120, 'Summary cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Please describe the issue in at least 10 characters')
    .max(1500, 'Description cannot exceed 1500 characters'),
  photo_urls: z
    .array(
      z
        .string()
        .refine(
          (val) =>
            /^\/api\/uploads\/[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(val) ||
            /^https:\/\/.+/.test(val),
          'Invalid photo attachment path',
        ),
    )
    .max(MAX_PHOTOS)
    .optional(),
  idempotency_key: z.string().min(8),
});

export const ticketLookupSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^CC-\d{3,6}$/, 'Enter a valid ticket ID such as CC-2048');

export const studentSignInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const studentSignUpSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(80),
  enrollment_no: z
    .string()
    .trim()
    .min(4, 'Enter your MITS enrollment number (e.g. 0901CS231045)')
    .max(24),
  email: z.string().trim().email('Enter a valid college or personal email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const adminClaimSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter staff full name').max(80),
  email: z.string().trim().email('Enter a valid staff email address'),
  password: z.string().min(8, 'Admin password must be at least 8 characters'),
});

export const workerRegisterSchema = z.object({
  roster_technician_id: z.string().trim().optional().nullable(),
  full_name: z.string().trim().min(2, 'Enter worker full name').max(80),
  specialty: z.enum(['electrical', 'it_network', 'plumbing', 'carpentry', 'ac']),
  phone: z.string().trim().min(7, 'Enter a valid contact number').max(24),
  email: z.string().trim().email('Enter a valid worker email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const updateStatusSchema = z.object({
  status: z.enum([
    'reported',
    'acknowledged',
    'assigned',
    'in_progress',
    'completed',
    'resolved',
  ]),
  note: z.string().trim().max(300).optional(),
});

export const workerUpdateStatusSchema = z.object({
  status: z.enum(['in_progress', 'completed']),
  note: z.string().trim().max(300).optional(),
  completion_photo_urls: z
    .array(
      z
        .string()
        .refine(
          (val) => /^\/api\/uploads\/[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(val),
          'Invalid completion photo attachment path',
        ),
    )
    .max(MAX_PHOTOS)
    .optional(),
});

export const adminVerifyIssueSchema = z.object({
  approved: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

export const assignTechnicianSchema = z.object({
  technicianId: z.string().trim().min(1).nullable(),
});

export const createComplaintSchema = z.object({
  complaint_type: z.enum(['false_completion', 'unresolved', 'partial_fix', 'other']),
  ticket_id: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^CC-\d{3,6}$/, 'Ticket ID must look like CC-2048')
    .optional()
    .or(z.literal(''))
    .nullable(),
  room_id: z.string().trim().max(40).optional().or(z.literal('')).nullable(),
  subject: z
    .string()
    .trim()
    .min(4, 'Subject must be at least 4 characters')
    .max(120, 'Subject cannot exceed 120 characters'),
  message: z
    .string()
    .trim()
    .min(10, 'Please explain the issue in at least 10 characters')
    .max(1500, 'Complaint details cannot exceed 1500 characters'),
});

export const adminComplaintUpdateSchema = z.object({
  status: z.enum(['open', 'under_review', 'resolved']),
  admin_response: z.string().trim().max(500).optional(),
  reopen_ticket: z.boolean().optional(),
});

export const instituteLoginSchema = z.object({
  institute_id: z
    .string()
    .trim()
    .min(3, 'Enter your unique Institute ID or enrollment number')
    .max(40, 'Institute ID cannot exceed 40 characters'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registrationRequestSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  institute_id: z
    .string()
    .trim()
    .min(3, 'Enter your unique Institute ID (e.g. BTCS26O1050)')
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9\-_/]{2,39}$/, 'Use letters, numbers, hyphens, or slashes only'),
  email: z.string().trim().email('Enter a valid email address'),
  department_id: z.string().trim().min(1, 'Select your department'),
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
});

export const reviewRegistrationSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  admin_note: z.string().trim().max(400).optional(),
  grant_role: z.enum(['student', 'faculty']).optional(),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  phone: z.string().trim().max(24).optional().nullable(),
  department_id: z.string().trim().max(60).optional().nullable(),
  designation: z.string().trim().max(80).optional().nullable(),
});

export const linkInstituteSchema = z.object({
  institute_id: z
    .string()
    .trim()
    .min(3, 'Enter your unique Institute ID')
    .max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9\-_/]{2,39}$/, 'Use letters, numbers, hyphens, or slashes only'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(140),
  body: z.string().trim().min(10, 'Message must be at least 10 characters').max(3000),
  category: z.enum(['general', 'maintenance', 'academic', 'safety', 'event']),
  audience: z.enum(['all', 'students', 'faculty', 'staff']),
  pinned: z.boolean().optional(),
  department_id: z.string().trim().max(60).optional().nullable(),
  expires_at: z.string().trim().max(40).optional().nullable(),
});

export const adminUpdateUserSchema = z.object({
  roles: z
    .array(z.enum(['student', 'faculty', 'worker', 'admin']))
    .min(1, 'At least one role is required')
    .optional(),
  account_status: z.enum(['active', 'pending_approval', 'rejected', 'suspended']).optional(),
  department_id: z.string().trim().max(60).optional().nullable(),
  designation: z.string().trim().max(80).optional().nullable(),
});

export const adminAssignFacultySchema = z.object({
  facultyUserId: z.string().trim().min(1).nullable(),
});

export const facultyUpdateIssueStatusSchema = z.object({
  status: z.enum(['acknowledged', 'in_progress']),
  note: z.string().trim().max(300).optional(),
});

export const updateSettingsSchema = z.object({
  require_registration_approval: z.boolean().optional(),
  maintenance_sla_hours: z.number().int().min(4).max(336).optional(),
  support_email: z.string().trim().email('Enter a valid support email').or(z.literal('')).optional(),
  campus_notice_banner: z.string().trim().max(240).optional(),
  allow_public_demo: z.boolean().optional(),
});

const locationIdPattern = /^[A-Za-z0-9][A-Za-z0-9\-_]{1,47}$/;

const buildingCategoryEnum = z.enum([
  'Academic Blocks',
  'Hostels',
  'Food Courts',
  'Sports Facilities',
  'Administrative Buildings',
]);

const floorCodeEnum = z.enum(['GF', 'FF', 'OUTDOOR']);

const roomTypeEnum = z.enum([
  'classroom',
  'smart_class',
  'lab',
  'seminar_hall',
  'staff_room',
  'hod_office',
  'admin',
  'toilet',
  'common',
  'amenity',
  'store',
]);

export const createBuildingSchema = z.object({
  id: z.string().trim().regex(locationIdPattern, 'Use letters, numbers, hyphens, or underscores (2-48 chars)'),
  name: z.string().trim().min(2, 'Building name must be at least 2 characters').max(100),
  code: z.string().trim().min(1, 'Short code is required').max(16),
  description: z.string().trim().max(600).optional().nullable(),
  category: buildingCategoryEnum.default('Academic Blocks'),
  model_key: z.string().trim().max(64).optional().nullable(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
});

export const updateBuildingSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  code: z.string().trim().min(1).max(16).optional(),
  description: z.string().trim().max(600).optional().nullable(),
  category: buildingCategoryEnum.optional(),
  model_key: z.string().trim().max(64).optional().nullable(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  sort_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
});

export const createFloorSchema = z.object({
  id: z.string().trim().regex(locationIdPattern, 'Use letters, numbers, hyphens, or underscores (2-48 chars)'),
  building_id: z.string().trim().min(2, 'Select a parent building').max(48),
  code: floorCodeEnum,
  label: z.string().trim().min(2, 'Floor label is required').max(60),
  level_order: z.number().int().min(-2).max(50).optional(),
  is_active: z.boolean().optional(),
});

export const updateFloorSchema = z.object({
  code: floorCodeEnum.optional(),
  label: z.string().trim().min(2).max(60).optional(),
  level_order: z.number().int().min(-2).max(50).optional(),
  is_active: z.boolean().optional(),
});

export const createRoomSchema = z.object({
  id: z.string().trim().regex(locationIdPattern, 'Use letters, numbers, hyphens, or underscores (2-48 chars)'),
  name: z.string().trim().min(2, 'Room name must be at least 2 characters').max(120),
  type: roomTypeEnum,
  building_id: z.string().trim().min(2, 'Select a parent building').max(48),
  floor_id: z.string().trim().min(2, 'Select a parent floor').max(48),
  wing: z.string().trim().min(1, 'Wing or zone is required').max(60),
  width: z.number().finite().positive().max(500).optional(),
  depth: z.number().finite().positive().max(500).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  is_active: z.boolean().optional(),
});

export const updateRoomSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  type: roomTypeEnum.optional(),
  building_id: z.string().trim().min(2).max(48).optional(),
  floor_id: z.string().trim().min(2).max(48).optional(),
  wing: z.string().trim().min(1).max(60).optional(),
  width: z.number().finite().positive().max(500).optional(),
  depth: z.number().finite().positive().max(500).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  is_active: z.boolean().optional(),
});

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return `${file.name}: Only JPEG, PNG, or WebP images are allowed.`;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `${file.name}: File exceeds the 5 MB limit.`;
  }
  return null;
}

export async function compressIssueImage(file: File): Promise<File> {
  if (file.size <= 350 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const cleanName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
          resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.82,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
