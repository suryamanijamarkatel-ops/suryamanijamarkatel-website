import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'student' | 'instructor' | 'admin';
export type AccessStatus = 'none' | 'pending' | 'approved' | 'revoked';
export type PaymentGateway = 'esewa' | 'khalti' | 'connectips' | 'card';
export type PaymentStatus = 'pending' | 'approved' | 'rejected';

export const SCHEMA_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 120,
  PHOTO_URL_MAX: 500,
  EMAIL_MAX: 200,
  PHONE_MAX: 40,
  MAX_LESSONS: 22,
  MODULE_TITLE_MAX: 160,
  LESSON_TITLE_MAX: 180,
  DESCRIPTION_MAX: 1200,
  VOCAB_MAX_ITEMS: 10,
  VOCAB_ITEM_MAX: 120,
  VIDEO_URL_MAX: 1000,
  STUDY_NOTES_MAX: 4000,
  TRANSACTION_REF_MAX: 120,
  REMARKS_MAX: 400,
  FEEDBACK_MESSAGE_MAX: 1500,
  FEEDBACK_REPLY_MAX: 1000,
  FREE_CLASS_SANSKRIT_MAX: 5000,
  FREE_CLASS_MEANING_MAX: 4000,
  WHATSAPP_MAX: 30,
  SITE_HEADLINE_MAX: 240,
  SITE_TEXT_MAX: 1500,
  SITE_MEDIA_MAX: 200000,
} as const;

export interface UserAccount {
  uid: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  accessStatus: AccessStatus;
  completedLessonIds: string[];
  lastLessonOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp;
}

export interface LessonMetadata {
  id: string;
  order: number;
  moduleTitle: string;
  title: string;
  sanskritTitle: string;
  description: string;
  durationMinutes: number;
  keyVocabulary: string[];
  isFreePreview: boolean;
  updatedAt?: Timestamp;
}

export interface LessonMedia {
  id: string;
  order: number;
  videoUrl: string;
  studyNotes: string;
  updatedAt?: Timestamp;
}

export interface PaymentSubmission {
  id: string;
  userId: string;
  userName: string;
  payerEmail: string;
  payerPhone: string;
  gateway: PaymentGateway;
  transactionRef: string;
  amountNpr: number;
  remarks: string;
  status: PaymentStatus;
  reviewedBy: string;
  reviewNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourseSettings {
  courseTitle: string;
  teacherName: string;
  feeNpr: number;
  feeUsd: number;
  esewaId: string;
  khaltiId: string;
  bankAccount: string;
  seeded: boolean;
  updatedAt?: Timestamp;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export interface QuizResult {
  uid: string;
  lessonId: string;
  order: number;
  score: number;
  totalMarks: number;
  passed: boolean;
  attempts: number;
  updatedAt?: Timestamp;
}

export interface LessonQuiz {
  lessonId: string;
  order: number;
  questions: QuizQuestion[];
  updatedAt?: Timestamp;
}

export interface StudyMaterialSection {
  heading: string;
  items: string[];
}

export interface PracticeExercise {
  prompt: string;
  answer: string;
}

export interface LessonStudyMaterial {
  lessonId: string;
  order: number;
  summary: string;
  sections: StudyMaterialSection[];
  practiceExercises: PracticeExercise[];
  updatedAt?: Timestamp;
}

export type LessonFeedbackType = 'doubt' | 'error_suggestion';
export type LessonFeedbackStatus = 'open' | 'resolved';

export interface LessonFeedback {
  id: string;
  userId: string;
  userName: string;
  lessonId: string;
  lessonOrder: number;
  lessonTitle: string;
  type: LessonFeedbackType;
  message: string;
  status: LessonFeedbackStatus;
  adminReply: string;
  resolvedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type FreeClassCategory =
  | 'stotra'
  | 'vaidik'
  | 'karmakanda'
  | 'grantha'
  | 'nitishloka';

export interface FreeClassItem {
  id: string;
  category: FreeClassCategory;
  title: string;
  sanskritText: string;
  meaningNepali: string;
  videoUrl: string;
  listenVideoUrl?: string;
  learnVideoUrl?: string;
  order: number;
  hidden?: boolean;
  updatedAt?: Timestamp;
}

export type HeroShowcaseMode = 'photo' | 'video' | 'notice';

export interface SiteConfig {
  adminWhatsapp: string;
  youtubeUrl?: string;
  facebookUrl?: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubtitle: string;
  heroShowcaseMode: HeroShowcaseMode;
  heroVideoUrl: string;
  heroNoticeTitle: string;
  heroNoticeBody: string;
  teacherTitle: string;
  teacherHeading: string;
  teacherBio: string;
  curriculumHeading: string;
  curriculumSubheading: string;
  updatedAt?: Timestamp;
}

export type SiteMediaId =
  | 'esewa_qr'
  | 'khalti_qr'
  | 'bank_qr'
  | 'teacher_photo'
  | 'hero_photo';

export interface SiteMedia {
  id: SiteMediaId;
  dataUrl: string;
  updatedAt?: Timestamp;
}
