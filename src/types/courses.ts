export interface NLobbyLearningResource {
  id: string;
  title: string;
  description: string;
  type: "document" | "video" | "assignment" | "quiz";
  url: string;
  subject: string;
  grade?: string;
  publishedAt: Date;
}

export interface CourseReportDetail {
  number: number;
  progress: number;
  score: number | null;
  expiration: string;
  name?: string;
  type?: string;
}

export interface CourseReport {
  count: number;
  allCount: number;
}

export interface CourseSchooling {
  attendanceCount: number;
  entryCount: number;
  necessaryCount: number;
}

export interface CourseTest {
  examStatus: number;
  periodicExamResult: number | null;
  makeupExamUrl: string | null;
}

export interface CourseAcquired {
  acquisitionStatus: number;
  academicCredit: number;
  approvedCredit: number;
  evaluation: string | null;
  criterionReferencedEvaluation: string | null;
}

export interface NLobbyRequiredCourse {
  curriculumCode: string;
  curriculumName: string;
  subjectCode: string;
  subjectName: string;
  subjectStatus: number;
  previousRegistration: boolean;
  report: CourseReport;
  reportDetails: CourseReportDetail[];
  schooling: CourseSchooling;
  test: CourseTest;
  acquired: CourseAcquired;
  // Additional computed fields for convenience
  termYear?: number;
  grade?: string;
  term?: number;
  progressPercentage?: number;
  averageScore?: number | null;
  isCompleted?: boolean;
  isInProgress?: boolean;
  [key: string]: unknown;
}

export interface TermYear {
  termYear: number;
  grade: string;
  term: number;
  subjectStatus: number;
  entryAvailability: boolean;
  entryStatus: number;
  testDetailDestinationUrl: string | null;
  courses: NLobbyRequiredCourse[];
}

export interface PreviousRegistration {
  previousRegistrationAcademicCredit: number;
  previousRegistrationCredit: number;
}

export interface EducationData {
  educationProcessName: string;
  previousRegistration: PreviousRegistration;
  termYears: TermYear[];
}

// Education API response types
export interface EducationApiResponseData {
  result?: {
    data?: EducationData;
    [key: string]: unknown;
  };
  data?: EducationData;
  educationProcessName?: string;
  termYears?: TermYear[];
  [key: string]: unknown;
}

// Exam related types
export interface ExamOneTimePassword {
  success: boolean;
  statusCode?: number;
  message?: string;
  password?: string;
}
